// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Node 18+ ESM tests for web/wasm and the hand-written JS adapter. No npm dependencies.
// Usage: node web/wasm/test_bridge.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadEngine } from '../site/assets/ttfx-bridge.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const wasmPath = path.join(root, 'web/site/assets/ttfx_web.wasm');
const nativePath = path.join(root, 'target/ttfx-blood');

const EFFECTS = [
  'highlight', 'wipe', 'colorshift', 'randomsequence', 'expand', 'scattered', 'waves',
  'middleout', 'pour', 'sweep', 'decrypt', 'beams', 'rain', 'bouncyballs', 'overflow',
  'slice', 'slide', 'spray', 'spotlights', 'binarypath', 'bubbles', 'blackhole',
  'errorcorrect', 'fireworks', 'unstable', 'synthgrid', 'rings', 'crumble', 'vhstape',
  'burn', 'smoke', 'print', 'orbittingvolley', 'matrix', 'laseretch', 'swarm',
  'thunderstorm', 'blooddrip', 'pulse',
];

function makeReq(overrides = {}) {
  return {
    effect: 'highlight',
    input: 'Hello, World!\n',
    options: [],
    seed: 42n,
    cols: 80,
    rows: 24,
    fps: 60,
    max_frames: 3000,
    no_color: false,
    wrap_text: false,
    xterm_colors: false,
    anchor_canvas: 'sw',
    anchor_text: 'sw',
    ...overrides,
  };
}

function ensureNative() {
  if (fs.existsSync(nativePath)) return;
  const env = { ...process.env };
  if (!env.BLOOD_CC && fs.existsSync('/mnt/development/gk-review/bv-bin/clang')) {
    env.BLOOD_CC = '/mnt/development/gk-review/bv-bin/clang';
  }
  let want = null;
  try {
    const lock = fs.readFileSync(path.join(root, 'package.lock'), 'utf8');
    const m = /refs\/tags\/v([0-9][0-9.]*)/.exec(lock);
    if (m) want = m[1];
  } catch { /* package.lock is optional for ad-hoc runs */ }
  const ver = spawnSync('blood', ['--version'], { env, encoding: 'utf8' });
  const isPinned = ver.status === 0 && (!want || (ver.stdout || '').startsWith(`blood ${want}`));
  if (!isPinned && want) {
    const toolchain = `/mnt/development/blood-${want}-toolchain`;
    if (fs.existsSync(toolchain)) env.PATH = `${toolchain}:${env.PATH || ''}`;
  }
  fs.mkdirSync(path.dirname(nativePath), { recursive: true });
  const built = spawnSync(
    'blood',
    ['build', 'ttfx_cli.main', '--release', '--opt', '3', '--lto', 'full', '-o', nativePath],
    { cwd: root, env, encoding: 'utf8' },
  );
  if (built.status !== 0) {
    throw new Error(`failed to build native ttfx: ${built.stderr || built.stdout || built.error}`);
  }
}

function nativeArgs(req, extra = []) {
  return [
    '--seed', String(req.seed),
    '--canvas-width', String(req.cols),
    '--canvas-height', String(req.rows),
    '--frame-rate', String(req.fps),
    '--max-frames', String(req.max_frames),
    '--virtual-clock',
    '--parity-dump',
    req.effect,
    ...(req.options || []),
    ...extra,
  ];
}

function nativeEnv(req) {
  return { ...process.env, COLUMNS: String(req.cols), LINES: String(req.rows) };
}

function runNativeParity(req) {
  const res = spawnSync(nativePath, nativeArgs(req), {
    input: req.input,
    env: nativeEnv(req),
    maxBuffer: 128 * 1024 * 1024,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`native parity failed (${res.status}): ${res.stderr}`);
  }
  const frames = parseParityOutput(res.stdout);
  const m = /frames=(\d+)/.exec(res.stderr.toString('utf8'));
  assert.ok(m, `native stderr missing frames=: ${res.stderr}`);
  assert.equal(Number(m[1]), frames.length, 'native stderr frame count matches stdout');
  return frames;
}

function parseParityOutput(buf) {
  const frames = [];
  let i = 0;
  while (i < buf.length) {
    let j = i;
    while (j < buf.length && buf[j] !== 0x0a) j++;
    if (j >= buf.length) throw new Error('truncated parity frame length');
    const lenText = buf.subarray(i, j).toString('ascii');
    if (!/^[0-9]+$/.test(lenText)) throw new Error(`bad parity length: ${lenText}`);
    const len = Number(lenText);
    i = j + 1;
    if (i + len > buf.length) throw new Error('truncated parity frame body');
    frames.push(Buffer.from(buf.subarray(i, i + len)));
    i += len;
    if (buf[i] !== 0x0a) throw new Error('missing parity frame newline');
    i += 1;
  }
  return frames;
}

function nativeRecord(req, dir) {
  const outPath = path.join(dir, 'native.ttfx');
  const res = spawnSync(
    nativePath,
    [
      'record', '-o', outPath,
      '--seed', String(req.seed),
      '--canvas-width', String(req.cols),
      '--canvas-height', String(req.rows),
      '--frame-rate', String(req.fps),
      '--max-frames', String(req.max_frames),
      '--virtual-clock',
      req.effect,
      ...(req.options || []),
    ],
    { input: req.input, env: nativeEnv(req), encoding: 'utf8' },
  );
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`native record failed (${res.status}): ${res.stderr}`);
  }
  return outPath;
}

if (!fs.existsSync(wasmPath)) {
  throw new Error(`missing ${wasmPath}; run tools/web/build_wasm.sh first`);
}
ensureNative();

const wasmBytes = fs.readFileSync(wasmPath);
const engine = await loadEngine({ wasmBytes });

const tests = [];
function test(name, fn) {
  tests.push({ name, fn });
}

test('wasm module has zero imports and the expected bridge exports', () => {
  const mod = new WebAssembly.Module(wasmBytes);
  assert.equal(WebAssembly.Module.imports(mod).length, 0);
  const names = WebAssembly.Module.exports(mod).map((ex) => ex.name).sort();
  assert.deepEqual(names, [
    '__blood_last_trap_ptr',
    '__wasm_call_ctors',
    'blood_alloc',
    'blood_free',
    'memory',
    'ttfx_web_close',
    'ttfx_web_export_html',
    'ttfx_web_export_ttfx',
    'ttfx_web_frame_len',
    'ttfx_web_meta_json',
    'ttfx_web_open',
    'ttfx_web_read_frame',
    'ttfx_web_step',
    'ttfx_web_version',
  ]);
  assert.equal(engine.version, 1);
});

test('basic highlight session: step/frame/meta, close, determinism', () => {
  const req = makeReq();
  const session = engine.open(req);
  try {
    const meta0 = session.meta();
    assert.deepEqual(meta0, { width: 80, height: 24, fps: 60, frame_index: 0, done: false });
    assert.equal(session.frame(), '');
    const frames = [];
    while (session.step()) {
      const f = session.frame();
      assert.ok(typeof f === 'string' && f.length > 0);
      frames.push(f);
    }
    assert.ok(frames.length > 0);
    const meta1 = session.meta();
    assert.equal(meta1.width, 80);
    assert.equal(meta1.height, 24);
    assert.equal(meta1.fps, 60);
    assert.equal(meta1.frame_index, frames.length);
    assert.equal(meta1.done, true);
    assert.equal(session.step(), false);
    // Current frame stays readable after the animation is done.
    assert.equal(session.frame().length, frames[frames.length - 1].length);
  } finally {
    session.close();
    session.close();
  }
  assert.throws(() => session.step(), /closed/);
  assert.throws(() => session.frame(), /closed/);
  assert.throws(() => session.meta(), /closed/);

  const a = engine.renderAll(req);
  const b = engine.renderAll(req);
  assert.deepEqual(a, b);
});

test('session step/meta/frame semantics on a small cap', () => {
  const session = engine.open(makeReq({ effect: 'highlight', max_frames: 3 }));
  try {
    assert.equal(session.frame(), '');
    assert.equal(session.step(), true);
    const f1 = session.frame();
    assert.ok(f1.length > 0);
    assert.equal(session.meta().frame_index, 1);
    assert.equal(session.meta().done, false);
    assert.equal(session.step(), true);
    assert.equal(session.frame(), session.frame());
    assert.equal(session.meta().frame_index, 2);
    assert.equal(session.step(), true);
    assert.equal(session.meta().frame_index, 3);
    assert.equal(session.meta().done, true);
    assert.equal(session.step(), false);
    assert.equal(session.frame().length > 0, true);
  } finally {
    session.close();
  }
});

test('defaults normalize and invalid JS request shapes throw', () => {
  const res = engine.renderAll({ effect: 'highlight', input: 'hi\n', max_frames: 2 });
  assert.equal(res.frames.length, 2);
  assert.deepEqual(res.meta, { width: 80, height: 24, fps: 60, frame_index: 2, done: true });
  assert.throws(() => engine.open(null), /request/);
  assert.throws(() => engine.open({ effect: 'highlight', input: 'hi', options: 'bad' }), /options/);
});

test('parity with native CLI frames (highlight, waves, blooddrip, matrix; seeds 1/42)', () => {
  for (const effect of ['highlight', 'waves', 'blooddrip', 'matrix']) {
    for (const seed of [1, 42]) {
      const req = makeReq({ effect, seed: BigInt(seed), max_frames: 20 });
      const web = engine.renderAll(req);
      const native = runNativeParity(req);
      assert.equal(web.frames.length, native.length, `${effect} seed=${seed} frame count`);
      for (let i = 0; i < native.length; i++) {
        assert.deepEqual(
          Buffer.from(web.frames[i], 'utf8'),
          native[i],
          `${effect} seed=${seed} frame=${i}`,
        );
      }
    }
  }
});

test('seed accepts number/bigint/decimal string with exact u64 serialization', () => {
  const big = 18446744073709551615n;
  const reqBig = makeReq({ effect: 'waves', seed: big, max_frames: 4 });
  const reqStr = { ...reqBig, seed: big.toString() };
  const a = engine.renderAll(reqBig);
  const b = engine.renderAll(reqStr);
  assert.deepEqual(a.frames, b.frames);
  const nativeBig = runNativeParity(reqBig).map((x) => x.toString('utf8'));
  assert.deepEqual(a.frames, nativeBig);

  const prec = makeReq({ effect: 'waves', seed: 9007199254740993n, max_frames: 4 });
  const webPrec = engine.renderAll(prec);
  const nativePrec = runNativeParity(prec).map((x) => x.toString('utf8'));
  assert.deepEqual(webPrec.frames, nativePrec);

  assert.throws(() => engine.open(makeReq({ seed: -1 })), /seed/);
  assert.throws(() => engine.open(makeReq({ seed: 1.5 })), /seed/);
  assert.throws(() => engine.open(makeReq({ seed: '0x10' })), /seed/);
  assert.throws(() => engine.open(makeReq({ seed: 2n ** 64n })), /seed/);
});

test('all 39 effects render with no open error', () => {
  let total = 0;
  for (const effect of EFFECTS) {
    const res = engine.renderAll(makeReq({
      effect,
      input: 'hello\nworld',
      options: [],
      seed: 42n,
      max_frames: 5,
    }));
    assert.ok(res.frames.length >= 1, `${effect} produced no frames`);
    assert.equal(res.meta.frame_index, res.frames.length);
    total += res.frames.length;
  }
  assert.equal(EFFECTS.length, 39);
  assert.ok(total >= EFFECTS.length, `expected at least one frame per effect, got ${total}`);
});

test('caps and invalid requests throw readable errors', () => {
  const cases = [
    [{ input: '   \n\t' }, /input is empty/],
    [{ cols: 19 }, /columns/],
    [{ cols: 241 }, /columns/],
    [{ rows: 7 }, /rows/],
    [{ rows: 121 }, /rows/],
    [{ fps: 0 }, /fps/],
    [{ fps: 61 }, /fps/],
    [{ max_frames: 3001 }, /max_frames/],
    [{ effect: 'no-such-effect' }, /unknown effect/],
    [{ options: ['--bogus'] }, /bad highlight options/],
    [{ anchor_canvas: 'bogus' }, /anchor_canvas/],
    [{ anchor_text: 'bogus' }, /anchor_text/],
  ];
  for (const [override, pattern] of cases) {
    assert.throws(
      () => engine.open(makeReq(override)),
      (err) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, pattern);
        return true;
      },
      `expected error matching ${pattern} for ${JSON.stringify(override)}`,
    );
  }
});

test('exportTtfx matches native record bytes; exportHtml matches native export', () => {
  const req = makeReq({ effect: 'highlight', seed: 42n, max_frames: 20 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttfx-bridge-test-'));
  try {
    const ttfxPath = nativeRecord(req, dir);
    const nativeTtfx = fs.readFileSync(ttfxPath);
    const webTtfx = engine.exportTtfx(req, 'highlight');
    assert.ok(webTtfx instanceof Uint8Array);
    assert.equal(Buffer.from(webTtfx.subarray(0, 4)).toString('ascii'), 'TTFX');
    assert.deepEqual(Buffer.from(webTtfx), nativeTtfx);

    const title = 'My <Title> & "Stuff"';
    const webHtml = engine.exportHtml(req, title);
    assert.ok(webHtml.startsWith('<!doctype html>'));
    assert.ok(webHtml.includes('My &lt;Title&gt; &amp; &quot;Stuff&quot;'));
    const htmlPath = path.join(dir, 'native.html');
    const res = spawnSync(
      nativePath,
      ['export', ttfxPath, '-o', htmlPath, '--title', title],
      { encoding: 'utf8' },
    );
    if (res.status !== 0) throw new Error(`native export failed: ${res.stderr}`);
    assert.equal(webHtml, fs.readFileSync(htmlPath, 'utf8'));

    assert.throws(
      () => engine.exportTtfx(makeReq({ cols: 10 }), 'x'),
      /columns/,
    );
    assert.throws(
      () => engine.exportHtml(makeReq({ input: '  ' }), 'x'),
      /input is empty/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

let failed = 0;
for (const { name, fn } of tests) {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(err && err.stack ? err.stack : err);
  }
}
if (failed > 0) {
  console.error(`${failed}/${tests.length} test(s) failed`);
  process.exit(1);
}
console.log(`${tests.length}/${tests.length} tests passed`);
