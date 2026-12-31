#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Node ESM test suite for the static web site (no dependencies).
//   node tools/web/test_site.mjs
// Set REQUIRE_BRIDGE=1 to make the optional wasm bridge smoke test mandatory.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SITE = path.join(ROOT, 'web', 'site');
const ASSETS = path.join(SITE, 'assets');

const recipeMod = await import(pathToFileURL(path.join(ASSETS, 'recipe.js')).href);
const sgrMod = await import(pathToFileURL(path.join(ASSETS, 'sgr.js')).href);

const {
  LIMITS, ANCHORS, ART_STYLES, RecipeError, normalizeRecipe, validateRecipe, canonicalJson,
  recipeToRequest, recipeSourceText, encodeRecipe, decodeRecipe, cliCommand, embedSnippet,
  tokenizeShell, shellQuote,
} = recipeMod;
const { parseAnsi, plainTextFromAnsi, finalPlainText, xterm256 } = sgrMod;

let passed = 0;
const failures = [];
const notes = [];

async function test(name, fn) {
  try {
    await fn();
    passed++;
  } catch (err) {
    failures.push({ name, err });
    console.error(`FAIL ${name}`);
    console.error(String((err && err.stack) || err).split('\n').map((l) => '  ' + l).join('\n'));
  }
}

async function rejects(fn, check) {
  let threw = false;
  try {
    await fn();
  } catch (err) {
    threw = true;
    if (check) check(err);
  }
  assert.ok(threw, 'expected function to throw');
}

const base = {
  v: 1,
  effect: 'waves',
  title: 'test recipe',
  text: 'hello\nworld',
  seed: '42',
  fps: 60,
  cols: 80,
  rows: 24,
  max_frames: 120,
  no_color: false,
  wrap_text: false,
  xterm_colors: false,
  anchor_canvas: 'sw',
  anchor_text: 'sw',
  options: ['--wave-count', '2'],
};

const b64url = (bytes) => btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const b64urlText = (s) => b64url(new TextEncoder().encode(s));
const hasCompression = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

async function deflateRaw(bytes) {
  const cs = new CompressionStream('deflate-raw');
  const out = new Response(cs.readable).arrayBuffer();
  const w = cs.writable.getWriter();
  await w.write(bytes);
  await w.close();
  return new Uint8Array(await out);
}

// ---------------------------------------------------------------------------
// recipe normalization + canonical JSON

await test('normalize: defaults, canonical key order, no input mutation', () => {
  const input = { effect: '  WAVES ', text: 'hi' };
  const r = normalizeRecipe(input);
  assert.equal(r.v, 1);
  assert.equal(r.effect, 'waves');
  assert.equal(r.text, 'hi');
  assert.equal(r.title, '');
  assert.equal(r.seed, '42');
  assert.equal(r.fps, 60);
  assert.equal(r.cols, 80);
  assert.equal(r.rows, 24);
  assert.equal(r.max_frames, 3000);
  assert.equal(r.no_color, false);
  assert.equal(r.wrap_text, false);
  assert.equal(r.xterm_colors, false);
  assert.equal(r.anchor_canvas, 'sw');
  assert.equal(r.anchor_text, 'sw');
  assert.deepEqual(r.options, []);
  assert.deepEqual(Object.keys(r), [
    'v', 'effect', 'title', 'text', 'seed', 'fps', 'cols', 'rows', 'max_frames',
    'no_color', 'wrap_text', 'xterm_colors', 'anchor_canvas', 'anchor_text', 'options',
  ]);
  assert.equal('flags' in r, false);
  assert.equal(input.effect, '  WAVES ');
  assert.deepEqual(validateRecipe(r), { ok: true, errors: [] });
  assert.equal(validateRecipe({ effect: 'x', cols: 2 }).ok, false);
});

await test('normalize: canonical JSON is deterministic across key orders', () => {
  const a = normalizeRecipe(base);
  const shuffled = {};
  for (const key of Object.keys(base).reverse()) shuffled[key] = base[key];
  const b = normalizeRecipe(shuffled);
  assert.equal(canonicalJson(base), canonicalJson(shuffled));
  assert.equal(canonicalJson(a), canonicalJson(b));
  assert.equal(canonicalJson(base), JSON.stringify(a));
  // options array and object are fresh copies
  const opts = ['--a', '1'];
  const c = normalizeRecipe({ ...base, options: opts });
  opts.push('--mutated');
  assert.deepEqual(c.options, ['--a', '1']);
  assert.deepEqual(normalizeRecipe(base).options, ['--wave-count', '2']);
});

await test('normalize: seed forms (string, number, bigint) and u64 bounds', () => {
  assert.equal(normalizeRecipe({ ...base, seed: 42 }).seed, '42');
  assert.equal(normalizeRecipe({ ...base, seed: 0 }).seed, '0');
  assert.equal(normalizeRecipe({ ...base, seed: '00042' }).seed, '42');
  assert.equal(normalizeRecipe({ ...base, seed: 18446744073709551615n }).seed, '18446744073709551615');
  assert.equal(normalizeRecipe({ ...base, seed: '18446744073709551615' }).seed, '18446744073709551615');
  assert.throws(() => normalizeRecipe({ ...base, seed: '18446744073709551616' }), RecipeError);
  assert.throws(() => normalizeRecipe({ ...base, seed: '-1' }), RecipeError);
  assert.throws(() => normalizeRecipe({ ...base, seed: '+1' }), RecipeError);
  assert.throws(() => normalizeRecipe({ ...base, seed: '0x10' }), RecipeError);
  assert.throws(() => normalizeRecipe({ ...base, seed: 1.5 }), RecipeError);
  assert.throws(() => normalizeRecipe({ ...base, seed: {} }), RecipeError);
  assert.throws(() => normalizeRecipe({ ...base, seed: null }), RecipeError);
});

await test('normalize: title sanitizes controls/bidi and clamps to 120 chars', () => {
  const r = normalizeRecipe({ ...base, title: '  a\u0000b\u202e  c  ' });
  assert.equal(r.title, 'a b c');
  const long = 'x'.repeat(200);
  assert.equal(normalizeRecipe({ ...base, title: long }).title.length, 120);
  const emoji = '😀'.repeat(130);
  assert.equal(Array.from(normalizeRecipe({ ...base, title: emoji }).title).length, 120);
});

await test('normalize: caps and type rejection', () => {
  const bads = [
    { cols: 19 }, { cols: 241 }, { cols: '80' }, { cols: 80.5 }, { cols: null },
    { rows: 7 }, { rows: 121 },
    { fps: 0 }, { fps: 61 },
    { max_frames: -1 }, { max_frames: 3001 },
    { anchor_canvas: 'x' }, { anchor_text: '' },
    { effect: 'Wave s' }, { effect: '' }, { effect: 'a'.repeat(50) },
    { text: 123 }, { title: 5 }, { v: 2 },
    { no_color: 'yes' }, { options: 'not-array' }, { options: [1] },
    { options: [''] }, { options: ['a\nb'] }, { options: Array(257).fill('--x') },
    { options: ['x'.repeat(513)] }, { flags: 1 }, { flags: 'x'.repeat(1025) },
  ];
  for (const patch of bads) {
    assert.throws(() => normalizeRecipe({ ...base, ...patch }), RecipeError, JSON.stringify(patch).slice(0, 80));
  }
  assert.equal(normalizeRecipe({ ...base, cols: 20, rows: 8, fps: 1, max_frames: 0 }).cols, 20);
  assert.equal(normalizeRecipe({ ...base, cols: 240, rows: 120, fps: 60, max_frames: 3000 }).rows, 120);
  assert.equal(ANCHORS.length, 9);
  assert.throws(() => normalizeRecipe(null), RecipeError);
  assert.throws(() => normalizeRecipe([]), RecipeError);
});

await test('normalize: text UTF-8 byte limit (8192) and malformed surrogates', () => {
  assert.equal(LIMITS.textBytes, 8192);
  normalizeRecipe({ ...base, text: 'a'.repeat(8192) });
  assert.throws(() => normalizeRecipe({ ...base, text: 'a'.repeat(8193) }), (e) => e.code === 'too-big');
  normalizeRecipe({ ...base, text: 'é'.repeat(4096) }); // 8192 bytes
  assert.throws(() => normalizeRecipe({ ...base, text: 'é'.repeat(4097) }), (e) => e.code === 'too-big');
  assert.throws(() => normalizeRecipe({ ...base, text: 'bad\uD800surrogate' }), RecipeError);
});

await test('normalize: optional art metadata validation and canonical key order', () => {
  assert.deepEqual(ART_STYLES, ['auto', 'block', 'classic', 'compact', 'mini']);
  const without = normalizeRecipe(base);
  assert.equal('art' in without, false);
  assert.equal(canonicalJson(base), JSON.stringify(without));
  const baseKeys = Object.keys(without);
  assert.deepEqual(baseKeys, [
    'v', 'effect', 'title', 'text', 'seed', 'fps', 'cols', 'rows', 'max_frames',
    'no_color', 'wrap_text', 'xterm_colors', 'anchor_canvas', 'anchor_text', 'options',
  ]);
  const withArt = normalizeRecipe({ ...base, art: { source: '  hello\nworld  ', style: ' block ' } });
  assert.deepEqual(withArt.art, { source: 'hello\nworld', style: 'block' });
  assert.deepEqual(Object.keys(withArt), [...baseKeys, 'art']);
  assert.deepEqual(validateRecipe(withArt), { ok: true, errors: [] });
  const withFlags = normalizeRecipe({ ...base, flags: '--x 1', art: { source: 'hi', style: 'auto' } });
  assert.deepEqual(Object.keys(withFlags), [...baseKeys, 'flags', 'art']);
  assert.equal('art' in normalizeRecipe({ ...base, art: null }), false);
  assert.equal('art' in normalizeRecipe({ ...base, art: undefined }), false);
  // source may be multilingual / multiline; style "auto" is allowed
  const uni = normalizeRecipe({ ...base, art: { source: 'héllo 世界 😀\nline 2', style: 'mini' } });
  assert.equal(uni.art.source, 'héllo 世界 😀\nline 2');
  normalizeRecipe({ ...base, art: { source: 'é'.repeat(4096), style: 'compact' } });
  // art is provenance only: request/CLI use the rendered text
  const artRecipe = normalizeRecipe({
    ...base, text: '█ █', art: { source: 'hi there', style: 'classic' },
  });
  assert.equal(recipeToRequest(artRecipe).input, '█ █');
  assert.equal('art' in recipeToRequest(artRecipe), false);
  assert.ok(cliCommand(artRecipe).includes("'█ █'"));
  assert.equal(recipeSourceText(artRecipe), 'hi there');
  assert.equal(recipeSourceText(base), base.text);
  const badArts = [
    'block', 5, [], true,
    { source: 'hi' },
    { source: 'hi', style: 'fancy' },
    { source: 'hi', style: '' },
    { source: 'hi', style: 1 },
    { source: null, style: 'auto' },
    { source: 5, style: 'auto' },
    { source: '   \n\t ', style: 'auto' },
    { source: 'bad\u0000nul', style: 'auto' },
    { source: 'bad\u0007bell', style: 'auto' },
    { source: 'bad\uD800surrogate', style: 'auto' },
  ];
  for (const art of badArts) {
    assert.throws(() => normalizeRecipe({ ...base, art }), RecipeError, JSON.stringify(art));
    assert.equal(validateRecipe({ ...base, art }).ok, false);
  }
  assert.throws(
    () => normalizeRecipe({ ...base, art: { source: 'a'.repeat(8193), style: 'auto' } }),
    (e) => e.code === 'too-big',
  );
});

await test('encode/decode: art metadata round-trips; no-art canonical payload unchanged', async () => {
  const artRecipe = normalizeRecipe({
    ...base,
    text: '█  █\n██ ██',
    art: { source: 'hi there', style: 'classic' },
  });
  const frag = await encodeRecipe(artRecipe);
  if (hasCompression) assert.ok(frag.startsWith('#r=1z.'), `expected 1z, got ${frag.slice(0, 8)}`);
  else assert.ok(frag.startsWith('#r=1j.'));
  const back = await decodeRecipe(frag);
  assert.deepEqual(back, artRecipe);
  assert.deepEqual(back.art, { source: 'hi there', style: 'classic' });
  const plain = '#r=1j.' + b64urlText(JSON.stringify(artRecipe));
  assert.deepEqual(await decodeRecipe(plain), artRecipe);
  const noArt = normalizeRecipe(base);
  assert.equal('art' in noArt, false);
  assert.equal(canonicalJson(noArt), JSON.stringify(noArt));
  assert.equal('art' in (await decodeRecipe('#r=1j.' + b64urlText(JSON.stringify(noArt)))), false);
  await rejects(
    () => decodeRecipe('#r=1j.' + b64urlText(JSON.stringify({ ...base, art: { source: 'x', style: 'nope' } }))),
    (e) => e.code === 'field',
  );
  // incompressible max-size source still respects the 8 KiB fragment cap
  let x = 0x51f15e0dn;
  let source = '';
  for (let i = 0; i < 8190; i++) {
    x ^= (x << 13n) & 0xffffffffn;
    x ^= x >> 7n;
    x ^= (x << 17n) & 0xffffffffn;
    source += String.fromCharCode(33 + Number(x % 94n));
  }
  await rejects(
    () => encodeRecipe({ ...base, text: 'x', art: { source, style: 'block' } }),
    (e) => e.code === 'too-big',
  );
});

// ---------------------------------------------------------------------------
// request mapping + CLI + tokenizer + embed

await test('recipeToRequest maps exact bridge fields and preserves seed string', () => {
  const recipe = normalizeRecipe({
    ...base,
    seed: '18446744073709551615',
    wrap_text: true,
    xterm_colors: true,
    no_color: true,
    anchor_canvas: 'c',
    anchor_text: 'n',
    flags: '--extra 1',
  });
  const req = recipeToRequest(recipe);
  assert.deepEqual(Object.keys(req).sort(), [
    'anchor_canvas', 'anchor_text', 'cols', 'effect', 'fps', 'input', 'max_frames',
    'no_color', 'options', 'rows', 'seed', 'wrap_text', 'xterm_colors',
  ]);
  assert.equal(req.input, 'hello\nworld');
  assert.equal(req.seed, '18446744073709551615');
  assert.equal(typeof req.seed, 'string');
  assert.equal(req.effect, 'waves');
  assert.deepEqual(req.options, ['--wave-count', '2']);
  assert.notEqual(req.options, recipe.options);
  assert.equal(req.cols, 80);
  assert.equal(req.rows, 24);
  assert.equal(req.fps, 60);
  assert.equal(req.max_frames, 120);
  assert.equal(req.no_color, true);
  assert.equal(req.wrap_text, true);
  assert.equal(req.xterm_colors, true);
  assert.equal(req.anchor_canvas, 'c');
  assert.equal(req.anchor_text, 'n');
});

await test('cliCommand: exact order, optional max-frames, flags and quoting', () => {
  const cmd = cliCommand(base);
  assert.equal(
    cmd,
    "printf %s 'hello\nworld' | ttfx --seed 42 --canvas-width 80 --canvas-height 24 --frame-rate 60 --max-frames 120 --virtual-clock --anchor-canvas sw --anchor-text sw waves --wave-count 2",
  );
  const noMax = cliCommand({ ...base, max_frames: 0, no_color: true, wrap_text: true, xterm_colors: true, anchor_canvas: 'c', anchor_text: 'n', options: ['--flag', 'a b'] });
  assert.equal(
    noMax,
    "printf %s 'hello\nworld' | ttfx --seed 42 --canvas-width 80 --canvas-height 24 --frame-rate 60 --virtual-clock --no-color --wrap-text --xterm-colors --anchor-canvas c --anchor-text n waves --flag 'a b'",
  );
  assert.equal(noMax.includes('--max-frames'), false);
  const order = ['--seed', '--canvas-width', '--canvas-height', '--frame-rate', '--max-frames', '--virtual-clock'];
  let last = -1;
  for (const token of order) {
    const at = cmd.indexOf(token);
    assert.ok(at > last, `${token} should appear after previous flag`);
    last = at;
  }
  const order2 = ['--seed', '--canvas-width', '--canvas-height', '--frame-rate', '--virtual-clock', '--no-color', '--wrap-text', '--xterm-colors', '--anchor-canvas', '--anchor-text'];
  last = -1;
  for (const token of order2) {
    const at = noMax.indexOf(token);
    assert.ok(at > last, `${token} should appear after previous flag`);
    last = at;
  }
  assert.equal(shellQuote('abc'), 'abc');
  assert.equal(shellQuote('a b'), "'a b'");
  assert.equal(shellQuote("it's"), "'it'\\''s'");
});

await test('cliCommand: printf quoting round-trips through /bin/sh for hostile text', () => {
  const texts = [
    'simple',
    "it's a test",
    'a "quoted" $HOME `cmd` \\ backslash',
    'line1\nline2\n',
    "'; rm -rf / #",
    '--not-a-flag #hash %percent',
    'emoji 😀 世界 █▓▒░',
  ];
  for (const text of texts) {
    const cmd = cliCommand({ ...base, text });
    const m = /^printf %s ('(?:[^']|'\\'')*') \|/.exec(cmd);
    assert.ok(m, `unexpected printf prefix for ${JSON.stringify(text)}`);
    const res = spawnSync('/bin/sh', ['-c', `printf %s ${m[1]}`], { encoding: 'utf8' });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, text);
  }
});

await test('tokenizeShell: shell-like quoting and errors', () => {
  assert.deepEqual(tokenizeShell(''), []);
  assert.deepEqual(tokenizeShell('   '), []);
  assert.deepEqual(tokenizeShell('--a 1 --b "two words"'), ['--a', '1', '--b', 'two words']);
  assert.deepEqual(tokenizeShell("--x 'single quoted' --y \"a\\\"b\\\\c\\$d\""), ['--x', 'single quoted', '--y', 'a"b\\c$d']);
  assert.deepEqual(tokenizeShell("a\\ b '' \"\""), ['a b', '', '']);
  assert.throws(() => tokenizeShell("--x 'oops"), (e) => e.code === 'flags');
  assert.throws(() => tokenizeShell('--x "oops'), (e) => e.code === 'flags');
  assert.throws(() => tokenizeShell("--x 'trail\\"), (e) => e.code === 'flags');
});

await test('embedSnippet: URL resolution, size, chrome=0 default, escaping', async () => {
  const evilTitle = '"><script>alert(1)</script>&';
  const snippet = await embedSnippet({ ...base, title: evilTitle }, { baseUrl: 'https://example.org/app/play.html' });
  assert.ok(snippet.startsWith('<iframe '));
  assert.ok(snippet.includes('src="https://example.org/app/embed.html?chrome=0#r='));
  assert.ok(snippet.includes('title="'));
  assert.equal(snippet.includes('<script>'), false);
  assert.ok(snippet.includes('&lt;script&gt;'));
  assert.ok(snippet.includes('width="640"'));
  assert.ok(snippet.includes('height="420"'));
  assert.ok(snippet.includes('loading="lazy"'));
  assert.ok(snippet.includes('allow="fullscreen"'));
  const rel = await embedSnippet(base);
  assert.ok(rel.includes('src="embed.html?chrome=0#r='));
  const chromed = await embedSnippet(base, { chrome: true });
  assert.ok(chromed.includes('src="embed.html#r='));
  assert.equal(chromed.includes('chrome=0'), false);
  assert.ok(chromed.includes('height="384"'));
  const custom = await embedSnippet(base, { baseUrl: 'https://example.org/app/', width: 480, height: 200 });
  assert.ok(custom.includes('src="https://example.org/app/embed.html?chrome=0#r='));
  assert.ok(custom.includes('width="480"'));
  assert.ok(custom.includes('height="200"'));
});

// ---------------------------------------------------------------------------
// fragment codec

await test('encode/decode roundtrip (compressed when supported, plain fallback)', async () => {
  const frag = await encodeRecipe(base);
  if (hasCompression) assert.ok(frag.startsWith('#r=1z.'), `expected 1z, got ${frag.slice(0, 8)}`);
  else assert.ok(frag.startsWith('#r=1j.'));
  const norm = normalizeRecipe(base);
  assert.deepEqual(await decodeRecipe(frag), norm);
  assert.deepEqual(await decodeRecipe(frag.slice(1)), norm); // r=...
  assert.deepEqual(await decodeRecipe('https://example.test/play.html' + frag), norm);
  assert.deepEqual(await decodeRecipe('?' + frag.slice(1)), norm);
  const longFrag = '#' + frag.slice(1);
  assert.ok(longFrag.length <= LIMITS.encodedMax + 1);
  // decode 1j payload directly even when compression is available
  const plainFrag = '#r=1j.' + b64urlText(JSON.stringify(norm));
  assert.deepEqual(await decodeRecipe(plainFrag), norm);
});

await test('unicode text, flags and options round-trip', async () => {
  const recipe = normalizeRecipe({
    ...base,
    effect: 'blooddrip',
    title: '血の雨 — blood',
    text: 'héllo 世界 █▓▒░\n\tquote \' " $ ` \\ end 😀',
    seed: '18446744073709551615',
    options: ['--drip-speed', '1.5', '--word', 'a b', '--empty-ish', "it's"],
    flags: '--drip-speed 1.5',
  });
  const frag = await encodeRecipe(recipe);
  const back = await decodeRecipe(frag);
  assert.deepEqual(back, recipe);
  assert.equal(back.text, recipe.text);
  assert.equal(back.title, '血の雨 — blood');
  assert.equal(back.flags, '--drip-speed 1.5');
  if (hasCompression) {
    const plain = await decodeRecipe('#r=1j.' + b64urlText(JSON.stringify(recipe)));
    assert.deepEqual(plain, recipe);
  }
});

await test('encode rejects oversized text and oversized link payloads', async () => {
  await rejects(() => encodeRecipe({ ...base, text: 'a'.repeat(8193) }), (e) => e.code === 'too-big');
  // Pseudo-random near-limit text is essentially incompressible and exceeds the 8 KiB link cap.
  let x = 0x12345678n;
  let text = '';
  for (let i = 0; i < 8190; i++) {
    x ^= (x << 13n) & 0xffffffffn;
    x ^= x >> 7n;
    x ^= (x << 17n) & 0xffffffffn;
    text += String.fromCharCode(33 + Number(x % 94n));
  }
  const recipe = normalizeRecipe({ ...base, text });
  let err = null;
  try {
    const frag = await encodeRecipe(recipe);
    notes.push(`incompressible 8190-byte text still fit in ${frag.length} chars`);
  } catch (e) {
    err = e;
  }
  if (hasCompression) {
    assert.ok(err && err.code === 'too-big', 'expected incompressible max text to exceed the 8 KiB encoded cap');
  }
});

await test('decode rejects malformed, oversized and hostile payloads', async () => {
  await rejects(() => decodeRecipe(''), (e) => e.code === 'fragment');
  await rejects(() => decodeRecipe('#r='), (e) => e.code === 'fragment');
  await rejects(() => decodeRecipe('#hello'), (e) => e.code === 'fragment');
  await rejects(() => decodeRecipe('#r=1x.abc'), (e) => e.code === 'fragment');
  await rejects(() => decodeRecipe('#r=2z.abc'), (e) => e.code === 'fragment');
  await rejects(() => decodeRecipe('#r=1j.!!!notbase64'), (e) => e.code === 'payload');
  await rejects(() => decodeRecipe('#r=1j.A'), (e) => e.code === 'payload'); // length % 4 == 1
  await rejects(() => decodeRecipe('#r=1j.' + b64urlText('not json')), (e) => e.code === 'json');
  await rejects(() => decodeRecipe('#r=1j.' + b64urlText('[]')), (e) => e.code === 'schema');
  await rejects(() => decodeRecipe('#r=1j.' + b64urlText(JSON.stringify({ ...base, v: 2 }))), (e) => e.code === 'version');
  await rejects(() => decodeRecipe('#r=1j.' + b64urlText(JSON.stringify({ ...base, cols: 999 }))), (e) => e.code === 'field');
  await rejects(() => decodeRecipe('#r=1j.' + b64urlText(JSON.stringify({ ...base, seed: '-5' }))), (e) => e.code === 'seed');
  // invalid UTF-8 in a plain payload
  await rejects(() => decodeRecipe('#r=1j.' + b64url(new Uint8Array([0xff, 0xfe, 0x00]))), (e) => e.code === 'payload');
  // encoded payload length cap (> 8 KiB) rejected before base64 decoding
  await rejects(() => decodeRecipe('#r=1j.' + 'A'.repeat(8200)), (e) => e.code === 'too-big');
  // valid JSON but > 64 KiB decoded (plain payload cannot exceed 8 KiB b64, use compressed)
  if (hasCompression) {
    const huge = new TextEncoder().encode(JSON.stringify({ ...base, text: 'a'.repeat(100000) }));
    const bomb = '#r=1z.' + b64url(await deflateRaw(huge));
    assert.ok(bomb.length < LIMITS.encodedMax, 'bomb should be tiny compressed');
    await rejects(() => decodeRecipe(bomb), (e) => e.code === 'too-big');
    await rejects(() => decodeRecipe('#r=1z.' + b64url(new Uint8Array([1, 2, 3, 4, 5]))), (e) => e.code === 'payload');
    // compressed JSON that is individually valid but exceeds decoded JSON cap
    const big = new TextEncoder().encode(JSON.stringify({ ...base, options: Array(300).fill('x'.repeat(200)) }));
    const bomb2 = '#r=1z.' + b64url(await deflateRaw(big));
    await rejects(() => decodeRecipe(bomb2), (e) => e.code === 'too-big' || e.code === 'field');
  }
});

// ---------------------------------------------------------------------------
// ANSI SGR parser

await test('sgr: basic SGR state, colors, reset and defaults', () => {
  const runs = parseAnsi('a\x1b[31mb\x1b[0;1;3;4mc\x1b[22;23;24;39md');
  assert.equal(runs.length, 4);
  assert.equal(runs[0].t, 'a');
  assert.equal(runs[0].st.fg, null);
  assert.equal(runs[1].t, 'b');
  assert.equal(runs[1].st.fg, '#800000');
  assert.equal(runs[2].t, 'c');
  assert.equal(runs[2].st.bold, true);
  assert.equal(runs[2].st.italic, true);
  assert.equal(runs[2].st.underline, true);
  assert.equal(runs[3].t, 'd');
  assert.equal(runs[3].st.fg, null);
  assert.equal(runs[3].st.bold, false);
  assert.equal(runs[3].st.italic, false);
  assert.equal(runs[3].st.underline, false);

  const bright = parseAnsi('\x1b[91mR\x1b[102mG\x1b[2mD\x1b[7mV');
  assert.equal(bright[0].st.fg, '#ff0000');
  assert.equal(bright[1].st.bg, '#00ff00');
  assert.equal(bright[2].st.dim, true);
  // reverse video swaps fg/bg (null -> theme defaults)
  assert.equal(bright[3].st.underline, false);
  const rev = parseAnsi('\x1b[7mX', { defaultFg: '#e3e1dd', defaultBg: '#090909' });
  assert.equal(rev[0].st.fg, '#090909');
  assert.equal(rev[0].st.bg, '#e3e1dd');
  const rev2 = parseAnsi('\x1b[31;44;7mX');
  assert.equal(rev2[0].st.fg, '#000080');
  assert.equal(rev2[0].st.bg, '#800000');

  const rgb = parseAnsi('\x1b[38;2;255;128;0;48;2;1;2;3mX');
  assert.equal(rgb[0].st.fg, 'rgb(255,128,0)');
  assert.equal(rgb[0].st.bg, 'rgb(1,2,3)');
  const idx = parseAnsi('\x1b[38;5;196mA\x1b[48;5;21mB\x1b[38;5;232mC');
  assert.equal(idx[0].st.fg, 'rgb(255,0,0)');
  assert.equal(idx[1].st.bg, 'rgb(0,0,255)');
  assert.equal(idx[2].st.fg, 'rgb(8,8,8)');
  assert.equal(xterm256(15), '#ffffff');
  assert.equal(xterm256(16), 'rgb(0,0,0)');
  assert.equal(xterm256(231), 'rgb(255,255,255)');
  assert.equal(xterm256(255), 'rgb(238,238,238)');
  // out of range channels clamp
  const clamp = parseAnsi('\x1b[38;2;999;300;12mX');
  assert.equal(clamp[0].st.fg, 'rgb(255,255,12)');
});

await test('sgr: strips OSC/DCS/CSI/C0/C1 and never emits raw escapes', () => {
  const evil = [
    'safe',
    '\x1b]8;;https://evil.example\x07LINK\x1b]8;;\x07',
    '\x1b]52;c;ZGF0YQ==\x1b\\',
    '\x1b[2J\x1b[1;1H\x1b[?25l',
    '\x1bPq#0;2;0;0;0\x1b\\',
    '\x1b_APC data\x1b\\',
    '\x1b^PM data\x1b\\',
    '\x07\x08\r\x00\x7f\x9b31m',
    '\x1b[31mRED\x1b[0m',
    'tail',
    '\x1b[1;2',
  ].join('');
  const runs = parseAnsi(evil);
  const plain = plainTextFromAnsi(evil);
  assert.equal(plain, 'safeLINKREDtail');
  for (const r of runs) {
    assert.equal(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/.test(r.t), false, 'control char leaked');
    assert.equal(r.t.includes('\x1b'), false);
  }
  assert.equal(runs[runs.length - 1].t, 'tail');
  assert.ok(runs.some((r) => r.t === 'RED' && r.st.fg === '#800000'));
  assert.equal(parseAnsi('a\n\tb')[0].t, 'a\n\tb');
  assert.equal(plainTextFromAnsi('\x1b'), '');
  assert.equal(finalPlainText(['x\x1b[31m   \n\n', 'final\x1b[0m   \n\n\n']), 'final');
  // colon subparams / unknown SGR are ignored safely (no crash, no color change)
  const colon = parseAnsi('\x1b[38:2::255:0:0mX');
  assert.equal(colon[0].t, 'X');
  assert.equal(colon[0].st.fg, null);
  const sgr = parseAnsi('\x1b[38;2;255;0;0;1mX');
  assert.equal(sgr[0].st.fg, 'rgb(255,0,0)');
  assert.equal(sgr[0].st.bold, true);
});

// ---------------------------------------------------------------------------
// static site checks

const PAGES = ['index.html', 'play.html', 'embed.html', 'effect.html'];
const REQUIRED_ASSETS = [
  'assets/site.css', 'assets/favicon.svg', 'assets/recipe.js', 'assets/sgr.js', 'assets/ui.js',
  'assets/engine.js', 'assets/player.js', 'assets/explore.js', 'assets/play.js',
  'assets/embed.js', 'assets/effect.js',
];

function read(file) {
  return fs.readFileSync(path.join(SITE, file), 'utf8');
}

await test('static: pages, assets, data files and counts', () => {
  for (const f of [...PAGES, ...REQUIRED_ASSETS, 'data/effects.json', 'data/gallery.json']) {
    assert.ok(fs.existsSync(path.join(SITE, f)), `missing ${f}`);
  }
  const effects = JSON.parse(read('data/effects.json')).effects;
  assert.equal(effects.length, 39);
  assert.equal(effects.reduce((n, fx) => n + fx.presets.length, 0), 84);
  const gallery = JSON.parse(read('data/gallery.json'));
  assert.equal(gallery.items.length, 15);
  assert.equal(gallery.featured.effect, 'waves');
  const ids = new Set(effects.map((fx) => fx.id));
  for (const it of gallery.items) assert.ok(ids.has(it.effect), `gallery effect ${it.effect} missing from manifest`);
  assert.ok(ids.has(gallery.featured.effect));
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'web', 'serve.py')));
});

await test('static: data examples carry fitted art metadata and cap fit', () => {
  const effects = JSON.parse(read('data/effects.json')).effects;
  const gallery = JSON.parse(read('data/gallery.json'));
  const specs = [];
  for (const fx of effects) {
    specs.push([`${fx.id}/default`, fx.default]);
    for (const preset of fx.presets) specs.push([`${fx.id}/${preset.name}`, preset]);
  }
  for (const item of gallery.items) specs.push([`gallery/${item.id}`, item]);
  for (const [label, spec] of specs) {
    const art = spec.art;
    assert.ok(art && typeof art === 'object' && !Array.isArray(art), `${label} art object`);
    assert.deepEqual(Object.keys(art).sort(), ['source', 'style'], `${label} art keys`);
    assert.equal(typeof art.source, 'string', `${label} art.source type`);
    assert.ok(art.source.trim().length > 0, `${label} art.source non-empty`);
    assert.equal(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(art.source), false, `${label} art.source controls`);
    assert.ok(ART_STYLES.includes(art.style), `${label} art.style`);
    assert.equal(typeof spec.text, 'string', `${label} text`);
    assert.ok(spec.text.length > 0 && spec.text !== art.source, `${label} generated art text`);
    const lines = spec.text.split('\n');
    assert.ok(lines.length >= 2 && lines.length <= 12, `${label} art height ${lines.length}`);
    assert.ok(lines.length <= spec.rows, `${label} art fits rows`);
    const maxWidth = Math.max(...lines.map((line) => Array.from(line).length));
    assert.ok(maxWidth <= 76 && maxWidth <= spec.cols, `${label} art width ${maxWidth}`);
  }
  const featured = gallery.featured;
  assert.equal(featured.id, 'ravenwood');
  assert.equal('art' in featured, false, 'curated featured keeps no generated art metadata');
  const colorshift = gallery.items.find((it) => it.id === 'colorshift-banner');
  assert.ok(colorshift && colorshift.art && typeof colorshift.art.source === 'string' && colorshift.art.source.length > 0 && colorshift.art.style === 'block', 'Colorshift keeps block art metadata');
  assert.ok(colorshift.text.includes('██████'), 'Colorshift block art');
  assert.equal(/[╗╔╝╚║═]/.test(colorshift.text), false, 'Colorshift old ANSI Shadow art replaced');
});

await test('static: local refs exist, no external assets/scripts/fonts, CSP present, no inline script/style', () => {
  for (const page of PAGES) {
    const html = read(page);
    assert.ok(/<meta http-equiv="Content-Security-Policy" content="[^"]*default-src 'self'[^"]*wasm-unsafe-eval/.test(html), `${page} CSP`);
    assert.ok(html.includes('<link rel="stylesheet" href="assets/site.css">'), `${page} stylesheet`);
    assert.ok(html.includes('<link rel="icon" href="assets/favicon.svg"'), `${page} icon`);
    assert.ok(html.includes('class="skip-link"'), `${page} skip link`);
    assert.equal(/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), false, `${page} has inline script`);
    assert.equal(/<style[\s>]/i.test(html), false, `${page} has inline style block`);
    assert.equal(/\son[a-z]+\s*=/i.test(html), false, `${page} has inline event handler`);
    assert.equal(/\sstyle\s*=/i.test(html), false, `${page} has inline style attribute`);
    assert.equal(/javascript:/i.test(html), false, `${page} has javascript: url`);
    assert.equal(/<(img|video|audio|source|iframe)\b/i.test(html), false, `${page} embeds media unexpectedly`);
    // local refs
    const refs = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    for (const ref of refs) {
      if (/^(https?:|mailto:|data:)/.test(ref)) {
        // external anchors are allowed only as <a href>, never as an asset/script
        const tag = html.slice(Math.max(0, html.indexOf(`"${ref}"`) - 120), html.indexOf(`"${ref}"`));
        assert.ok(/<a\b[^>]*$/.test(tag), `${page} external ref not an anchor: ${ref}`);
        continue;
      }
      if (ref.startsWith('#')) continue;
      const clean = ref.split('#')[0].split('?')[0];
      const target = path.join(SITE, clean.startsWith('/') ? clean.slice(1) : clean);
      assert.ok(fs.existsSync(target), `${page} references missing local file ${ref}`);
    }
    // external anchors must not leak referrer/window opener
    for (const m of html.matchAll(/<a\b[^>]*href="https?:[^"]*"[^>]*>/g)) {
      assert.ok(/rel="[^"]*noopener/.test(m[0]), `${page} external link missing rel=noopener: ${m[0].slice(0, 80)}`);
    }
  }
  // CSS must not pull remote assets or import sheets
  const css = read('assets/site.css');
  assert.equal(/@import/i.test(css), false);
  assert.equal(/url\(\s*['"]?https?:/i.test(css), false);
  assert.equal(/https?:\/\/(?!www\.w3\.org\/)/i.test(css), false);
  // Layout regressions: no internal scrollbars in terminals, tables or snippets.
  assert.equal(/overflow-x:\s*auto/i.test(css), false, 'CSS should not create horizontal scroll containers');
  assert.equal(/min-width:\s*480px/i.test(css), false, 'flags table must not force a fixed min width');
  assert.ok(/\.screen\s*\{[^}]*overflow:\s*hidden/s.test(css), '.screen must clip, not scroll');
  assert.ok(css.includes('container-type: inline-size'), 'terminal viewers use inline-size container queries');
  assert.ok(css.includes('container-type: size'), 'gallery/embed terminals use size container queries');
  assert.ok(css.includes('var(--cols, 80) * 0.62'), 'terminal font fits width from --cols');
  assert.ok(css.includes('var(--rows, 24) * 1.22'), 'terminal font fits height from --rows');
  assert.ok(/white-space:\s*pre-wrap/.test(css), 'code/preset output wraps instead of scrolling');
  for (const f of ['assets/explore.js', 'assets/play.js', 'assets/embed.js', 'assets/effect.js']) {
    assert.ok(read(f).includes("setProperty('--rows'"), `${f} must set --rows alongside --cols`);
  }
  for (const page of PAGES) {
    assert.equal(/\bscrollable\b/.test(read(page)), false, `${page} has a stale scrollable label`);
  }
  // JS dynamic imports must stay local
  for (const f of REQUIRED_ASSETS.filter((a) => a.endsWith('.js'))) {
    const js = read(f);
    assert.equal(/import\s*\(?\s*['"`]https?:/i.test(js), false, `${f} imports remote module`);
    assert.equal(/\bimport\s+[^;]*from\s+['"`]https?:/i.test(js), false, `${f} imports remote module`);
    assert.equal(/fetch\s*\(\s*['"`]https?:/i.test(js), false, `${f} fetches remote url`);
  }
});

await test('static: JS syntax + no unsafe DOM sinks / storage / eval', () => {
  for (const f of REQUIRED_ASSETS.filter((a) => a.endsWith('.js'))) {
    const js = read(f);
    const check = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: js, encoding: 'utf8' });
    assert.equal(check.status, 0, `${f} syntax error:\n${check.stderr}`);
    assert.equal(/\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write\s*\(|document\.writeln\s*\(/.test(js), false, `${f} uses HTML string sink`);
    assert.equal(/\beval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*['"`]/.test(js), false, `${f} uses eval/string timer`);
    assert.equal(/srcdoc|document\.cookie|localStorage|sessionStorage|indexedDB|sendBeacon/.test(js), false, `${f} uses storage/cookies/beacon`);
    assert.equal(/<script/i.test(js.replace(/\/\/[^\n]*/g, '')), false, `${f} embeds an inline script string`);
  }
  // bridge loader must import the real bridge module
  const engineJs = read('assets/engine.js');
  assert.ok(engineJs.includes("import('./ttfx-bridge.js')"), 'engine.js must import ./ttfx-bridge.js');
});

await test('static: HTML ids used by page scripts exist', () => {
  const scriptIds = {
    'assets/play.js': ['play-btn', 'restart-btn', 'frame-range', 'effect-sel', 'text-input', 'seed-input', 'copy-link', 'copy-cli', 'copy-embed', 'dl-ttfx', 'dl-html', 'dl-json', 'cli-out', 'embed-out', 'render-error', 'global-alert', 'art-style', 'art-apply', 'art-auto', 'art-status'],
    'assets/embed.js': ['embed-root', 'embed-play', 'embed-restart', 'embed-loop', 'embed-speed', 'embed-fullscreen', 'embed-copy-text', 'embed-dl-ttfx', 'embed-dl-html', 'embed-open', 'embed-error', 'embed-player', 'embed-term', 'embed-semantic'],
    'assets/effect.js': ['effect-title', 'effect-blurb', 'effect-tags', 'flags-body', 'default-body', 'preset-list', 'presets-note', 'sample-term', 'sample-play', 'sample-final', 'sample-restart', 'sample-screen', 'open-playground'],
  };
  const pages = { 'assets/play.js': 'play.html', 'assets/embed.js': 'embed.html', 'assets/effect.js': 'effect.html' };
  for (const [script, htmlFile] of Object.entries(pages)) {
    const html = read(htmlFile);
    const js = read(script);
    const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
    for (const id of scriptIds[script]) {
      assert.ok(ids.has(id), `${htmlFile} missing id="${id}" used by ${script}`);
    }
    // Every static getElementById in the script should exist in HTML
    for (const m of js.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
      assert.ok(ids.has(m[1]), `${htmlFile} missing getElementById('${m[1]}')`);
    }
  }
});

await test('static: playground studio wiring (quick looks, surprise, centered staging, loop, fullscreen)', () => {
  const html = read('play.html');
  const js = read('assets/play.js');
  const css = read('assets/site.css');
  for (const id of [
    'term-frame', 'preview-expand', 'preview-origin', 'preview-effect', 'preview-blurb',
    'preview-cli', 'preview-copy-cli', 'preview-copy-status', 'looks', 'surprise-btn', 'presets',
  ]) {
    assert.ok(html.includes(`id="${id}"`), `play.html missing id="${id}"`);
  }
  assert.ok(/<input type="checkbox" id="loop-chk"[^>]*\bchecked\b/.test(html), 'loop should be checked by default');
  assert.ok(/anchor_canvas:\s*[^,\n]*['"]c['"]/.test(js), 'playground recipes should center canvas by default');
  assert.ok(/anchor_text:\s*[^,\n]*['"]c['"]/.test(js), 'playground recipes should center text by default');
  for (const needle of [
    'buildLookCatalog', 'buildLooks', 'applyLook', 'surprisePick', 'look-card',
    'preset-card', "querySelectorAll('button.preset-card')",
    'requestFullscreen', 'exitFullscreen', 'fullscreenchange',
  ]) {
    assert.ok(js.includes(needle), `play.js missing ${needle}`);
  }
  assert.ok(js.includes('preview-cli') && js.includes('preview-copy-cli'), 'CLI strip wiring');
  assert.ok(/\.play-preview \.term-frame:fullscreen \.screen\s*\{[^}]*container-type:\s*size/s.test(css), 'fullscreen stage fits via size container');
  assert.ok(/\.look-snippet\s*\{[^}]*overflow:\s*hidden/s.test(css), 'quick-look snippets clip instead of scrolling');
  assert.ok(/\.stage-cli-cmd\s*\{[^}]*overflow:\s*hidden/s.test(css), 'CLI strip clamps instead of scrolling');
  assert.equal(/overflow-y:\s*(auto|scroll)/.test(css.replace(/textarea\s*\{[^}]*\}/g, '')), false, 'no new vertical scroll containers');
});

await test('static: ASCII-art toolbar ids, banner wiring, paste auto-art and auto-height', () => {
  const html = read('play.html');
  const js = read('assets/play.js');
  const css = read('assets/site.css');
  for (const id of ['art-style', 'art-apply', 'art-auto', 'art-status']) {
    assert.ok(html.includes(`id="${id}"`), `play.html missing id="${id}"`);
  }
  assert.ok(/<select id="art-style"[^>]*>/.test(html), 'art-style select');
  for (const style of ['auto', 'block', 'classic', 'compact', 'mini']) {
    assert.ok(new RegExp(`<option value="${style}"`).test(html), `art-style missing ${style}`);
  }
  assert.ok(/<option value="auto"[^>]*selected/.test(html), 'art-style defaults to auto');
  assert.ok(/<button[^>]*class="btn btn-sm[^"]*"[^>]*id="art-apply"[^>]*type="button"[^>]*>\s*bannerize\s*<\/button>/.test(html), 'art-apply button');
  assert.ok(/<input type="checkbox" id="art-auto"[^>]*\bchecked\b/.test(html), 'art-auto should be checked by default');
  assert.ok(/<span id="art-status" role="status" aria-live="polite">/.test(html), 'art-status live region');
  for (const needle of [
    'engine.banner', '.banner(', 'art-style', 'art-apply', 'art-auto', 'art-status',
    'state.art', 'artText', "addEventListener('paste'", 'isBannerCandidate',
    'resizeTextarea', 'scrollHeight', 'clampBannerCaps', 'maxCols', 'maxRows',
    'cols-input', 'rows-input', 'scheduleArtRefit', 'plain fallback',
  ]) {
    assert.ok(js.includes(needle), `play.js missing ${needle}`);
  }
  assert.ok(/art:\s*item\.art/.test(js) && /art:\s*preset\.art/.test(js) && /art:\s*d\.art/.test(js), 'recipe constructors preserve art metadata');
  assert.ok(js.includes('ART_STYLES') && js.includes('LIMITS'), 'play.js imports art schema helpers');
  assert.ok(css.includes('.art-toolbar'), 'CSS has art toolbar styles');
  assert.ok(css.includes('.art-status-line'), 'CSS has art status styles');
  assert.ok(/\.art-status-line #art-status\[data-state="error"\]/.test(css), 'CSS has art error status style');
});

await test('static: recipe CLI/download/embed wiring in play.js and reduced-motion guards', () => {
  const play = read('assets/play.js');
  for (const needle of ['exportTtfx', 'exportHtml', 'replaceState', 'tokenizeShell', 'embedSnippet', 'cliCommand', 'recipeToRequest']) {
    assert.ok(play.includes(needle), `play.js missing ${needle}`);
  }
  for (const f of ['assets/play.js', 'assets/embed.js', 'assets/explore.js', 'assets/effect.js']) {
    const js = read(f);
    assert.ok(js.includes('prefers-reduced-motion') || js.includes('watchReducedMotion') || js.includes('reduced'), `${f} reduced-motion handling`);
  }
  assert.ok(read('assets/ui.js').includes('prefers-reduced-motion'));
  assert.ok(read('assets/embed.js').includes("location.hash.indexOf('#r=') === 0"));
  assert.ok(read('assets/embed.js').includes("addEventListener('hashchange'"), 'embed.js reacts to in-tab recipe hash changes');
  // no autoplaying gallery: gallery items only play on explicit click (no loadEngine at setup time outside handlers)
  const explore = read('assets/explore.js');
  assert.ok(explore.includes('toggleCard'));
  assert.ok(explore.includes('stopActive'));
});

await test('static: UX polish wiring (pulse still, retry, offscreen resume, autoplay intent, transparent, fullscreen, paste, contrast, touch)', () => {
  const explore = read('assets/explore.js');
  const play = read('assets/play.js');
  const embed = read('assets/embed.js');
  const effect = read('assets/effect.js');
  const css = read('assets/site.css');
  const indexHtml = read('index.html');
  const effectHtml = read('effect.html');
  const embedHtml = read('embed.html');
  const playHtml = read('play.html');

  // Explore: single-frame still state, retry guard/reset, offscreen auto-resume.
  assert.ok(explore.includes("state === 'still'"), 'gallery handles still state');
  assert.ok(explore.includes("'1 frame · still'"), 'single-frame status copy');
  assert.ok(explore.includes('offscreenPaused') && explore.includes('shouldResume'), 'offscreen pause tracks resume');
  assert.ok(explore.includes('if (active.player) {') && explore.includes('active = null;'), 'failed active card retry is guarded');
  assert.ok(indexHtml.includes('reduced motion starts on the final frame'), 'featured reduced-motion note is accurate');
  assert.equal(indexHtml.includes('paused under reduced motion'), false);
  assert.ok(indexHtml.includes('<main id="main" class="wrap" tabindex="-1">'), 'skip-link target focusable on index');
  assert.ok(playHtml.includes('tabindex="-1"') && effectHtml.includes('tabindex="-1"') && embedHtml.includes('tabindex="-1"'), 'skip-link targets focusable');

  // Effect docs: presets note element + single-frame grammar.
  assert.ok(effectHtml.includes('id="presets-note"'), 'effect.html has #presets-note');
  assert.ok(effect.includes("'1 frame · still'") && effect.includes('finalStatus'), 'effect.js handles single frame copy');

  // Playground: autoplay intent is not latched off by still/done, direct loads hide quick looks, paste guard, status dedupe, stale copy status.
  assert.equal(play.includes('state.wantPlaying = playing'), false, 'onPlayerState must not latch wantPlaying from playback states');
  assert.ok(play.includes('state.wantPlaying = true') && play.includes('state.wantPlaying = false'), 'explicit play/pause intent tracking');
  assert.ok(play.includes("body.classList.add('direct-load')"), 'direct effect/hash loads mark body');
  assert.ok(css.includes('body.direct-load .quick-looks'), 'quick looks collapse on direct mobile loads');
  assert.ok(play.includes('coversAll'), 'paste auto-art uses selection guard');
  assert.equal(play.includes('ev.shiftKey'), false, 'paste auto-art has no dead modifier check');
  assert.ok(play.includes('selectionStart') && play.includes('selectionEnd'), 'paste guard checks selection');
  assert.ok(play.includes('split(/;\\s*/)'), 'art status dedupes message bits');
  assert.ok(play.includes('cannot continue:') && play.includes("refs['copy-status'].textContent = ''"), 'stale copy status clears');

  // Embed: transparent mode on html, fullscreen state, known-effect validation, single-frame copy.
  assert.ok(embed.includes("document.documentElement.classList.add('bg-transparent')"), 'transparent bg applies to html');
  assert.ok(css.includes('html.bg-transparent') && css.includes('html.bg-transparent .term-frame') && css.includes('html.bg-transparent .screen'), 'transparent CSS overrides html/frame/screen');
  assert.ok(embed.includes("addEventListener('fullscreenchange'") && embed.includes("btn.textContent = active ? 'exit fullscreen' : 'fullscreen'"), 'embed fullscreen state reflected');
  assert.ok(embed.includes("loadJson('data/effects.json')") && embed.includes('knownEffects'), 'embed validates effect ids against manifest');
  assert.ok(embed.includes("'1 frame · still'") && embed.includes('single ?'), 'embed single-frame copy/controls');

  // CSS: no terminal floor clipping, contrast tokens, coarse touch targets.
  assert.equal(/clamp\(5px/.test(css), false, 'no 5px terminal font floor');
  assert.ok(css.includes('font-size: min(calc(100cqw / (var(--cols, 80) * 0.62)), 17px)'), 'terminal font scales down exactly');
  assert.equal(/#77756f|#6b6a65/.test(css), false, 'failing muted contrast colors removed');
  assert.ok(/\.ecard-meta\s*\{[^}]*color:\s*var\(--muted\)/.test(css), 'ecard-meta uses muted token');
  assert.ok(/\.preset-card-meta\s*\{[^}]*color:\s*var\(--muted\)/.test(css), 'preset-card-meta uses muted token');
  assert.ok(/\.foot-meta\s*\{[^}]*color:\s*var\(--muted\)/.test(css), 'foot-meta uses muted token');
  assert.ok(/input::placeholder[^}]*color:\s*var\(--muted\)/.test(css), 'placeholder uses muted token');
  assert.ok(css.includes('.embed-root .transport .btn { min-height: 44px; }'), 'embed transport coarse target');
  assert.ok(css.includes('.inline-label select, .art-toolbar .inline-label select { min-height: 44px; }'), 'select coarse target');
  assert.ok(css.includes('input[type="range"], .transport input[type="range"] { height: 44px; }'), 'range coarse target');
  assert.ok(css.includes('.gcard-title a { display: inline-flex; align-items: center; min-height: 44px; }'), 'gallery title link coarse target');
});

// ---------------------------------------------------------------------------
// optional real wasm bridge smoke test

await test('bridge smoke: real wasm renders a tiny recipe (when built)', async () => {
  const bridgePath = path.join(ASSETS, 'ttfx-bridge.js');
  const wasmPath = path.join(ASSETS, 'ttfx_web.wasm');
  if (!fs.existsSync(bridgePath) || !fs.existsSync(wasmPath)) {
    notes.push('bridge/wasm not present yet — skipped real-engine smoke (build with bash tools/web/build_wasm.sh)');
    return;
  }
  try {
    const mod = await import(pathToFileURL(bridgePath).href + `?t=${Date.now()}`);
    assert.equal(typeof mod.loadEngine, 'function');
    const engine = await mod.loadEngine({ wasmBytes: fs.readFileSync(wasmPath) });
    const req = recipeToRequest({
      effect: 'pulse', text: 'hi', seed: '1', cols: 20, rows: 8, fps: 10, max_frames: 2,
      options: [], anchor_canvas: 'sw', anchor_text: 'sw',
    });
    const res = await engine.renderAll(req);
    assert.ok(res && Array.isArray(res.frames) && res.frames.length >= 1, 'renderAll frames');
    assert.equal(typeof res.frames[0], 'string');
    assert.ok(res.frames[0].length > 0);
    notes.push(`bridge smoke ok: pulse 20x8 -> ${res.frames.length} frames, first ${res.frames[0].length} chars`);
    const ttfx = await engine.exportTtfx(req, 'smoke');
    assert.ok(ttfx instanceof Uint8Array && ttfx.length > 8);
    notes.push(`exportTtfx ok: ${ttfx.length} bytes`);
    const html = await engine.exportHtml(req, 'smoke');
    assert.equal(typeof html, 'string');
    assert.ok(html.includes('<!doctype html') || html.includes('<!DOCTYPE html'));
    notes.push(`exportHtml ok: ${html.length} chars`);
  } catch (err) {
    if (process.env.REQUIRE_BRIDGE === '1') throw err;
    notes.push('bridge smoke failed (soft): ' + (err && err.message ? err.message : String(err)));
  }
});

// ---------------------------------------------------------------------------

for (const n of notes) console.log('note: ' + n);
if (failures.length) {
  console.error(`\n${failures.length} test(s) failed, ${passed} passed`);
  process.exit(1);
}
console.log(`\nok — ${passed} tests passed`);
