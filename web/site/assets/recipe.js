// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Pure recipe codec for the ttfx web platform.
//
// No DOM or host dependencies: this module runs unchanged in browsers and Node.
// A recipe is the editable, deterministic description of a ttfx render:
//
//   { v: 1, effect, title, text, seed (decimal u64 string), fps, cols, rows,
//     max_frames, no_color, wrap_text, xterm_colors, anchor_canvas, anchor_text,
//     options, flags?, art? }  // art = { source, style }
//
// Fragments are `#r=1z.<base64url(deflate-raw(canonical JSON))>` when
// CompressionStream("deflate-raw") is available, otherwise
// `#r=1j.<base64url(utf8 canonical JSON)>` (j = plain JSON, z = deflate).

export const LIMITS = Object.freeze({
  schemaVersion: 1,
  textBytes: 8192,
  titleChars: 120,
  flagsBytes: 1024,
  optionsMax: 256,
  optionTokenBytes: 512,
  encodedMax: 8192,
  decodedMax: 65536,
  colsMin: 20,
  colsMax: 240,
  rowsMin: 8,
  rowsMax: 120,
  fpsMin: 1,
  fpsMax: 60,
  maxFramesMin: 0,
  maxFramesMax: 3000,
  seedMax: (1n << 64n) - 1n,
});

export const ANCHORS = Object.freeze(['nw', 'n', 'ne', 'w', 'c', 'e', 'sw', 's', 'se']);

export const ART_STYLES = Object.freeze(['auto', 'block', 'classic', 'compact', 'mini']);

export const DEFAULT_ANCHOR = 'sw';

export const RECIPE_DEFAULTS = Object.freeze({
  title: '',
  text: '',
  seed: '42',
  fps: 60,
  cols: 80,
  rows: 24,
  max_frames: 3000,
  no_color: false,
  wrap_text: false,
  xterm_colors: false,
  anchor_canvas: DEFAULT_ANCHOR,
  anchor_text: DEFAULT_ANCHOR,
  options: Object.freeze([]),
  flags: '',
});

export class RecipeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RecipeError';
    this.code = code;
  }
}

const encoder = new TextEncoder();
const strictDecoder = new TextDecoder('utf-8', { fatal: true });

const EFFECT_RE = /^[a-z][a-z0-9_-]{0,47}$/;
const BIDI_RE = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
// C0 except tab/newline, DEL, C1 controls.
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

function byteLength(s) {
  return encoder.encode(s).length;
}

function isWellFormed(s) {
  if (typeof s.isWellFormed === 'function') return s.isWellFormed();
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = s.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      return false;
    }
  }
  return true;
}

export function sanitizeTitle(value, maxChars = LIMITS.titleChars) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(CONTROL_RE, ' ').replace(BIDI_RE, '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  const cps = Array.from(cleaned);
  return cps.length <= maxChars ? cleaned : cps.slice(0, maxChars).join('').trimEnd();
}

function readBoolean(input, key, fallback) {
  if (input[key] === undefined) return fallback;
  if (typeof input[key] !== 'boolean') {
    throw new RecipeError('field', `${key} must be a boolean`);
  }
  return input[key];
}

function readInt(input, key, min, max, fallback) {
  const raw = input[key];
  if (raw === undefined) return fallback;
  const n = raw;
  if (typeof n !== 'number' || !Number.isInteger(n)) {
    throw new RecipeError('field', `${key} must be an integer`);
  }
  if (n < min || n > max) {
    throw new RecipeError('field', `${key} must be in ${min}..${max} (got ${n})`);
  }
  return n;
}

function readSeed(input) {
  const raw = input.seed;
  if (raw === undefined) return RECIPE_DEFAULTS.seed;
  let value;
  if (typeof raw === 'bigint') {
    value = raw;
  } else if (typeof raw === 'number') {
    if (!Number.isInteger(raw) || !Number.isFinite(raw)) {
      throw new RecipeError('seed', 'seed must be an unsigned 64-bit integer');
    }
    if (raw < 0) throw new RecipeError('seed', 'seed must be >= 0');
    if (!Number.isSafeInteger(raw)) {
      throw new RecipeError('seed', 'seed is too large as a number; pass it as a decimal string');
    }
    value = BigInt(raw);
  } else if (typeof raw === 'string') {
    const s = raw.trim();
    if (!/^[0-9]+$/.test(s)) throw new RecipeError('seed', 'seed must be a decimal u64 string');
    try {
      value = BigInt(s);
    } catch {
      throw new RecipeError('seed', 'seed must be a decimal u64 string');
    }
  } else {
    throw new RecipeError('seed', 'seed must be a decimal u64 string');
  }
  if (value < 0n || value > LIMITS.seedMax) {
    throw new RecipeError('seed', 'seed must fit in an unsigned 64-bit integer');
  }
  return value.toString(10);
}

function readAnchor(input, key) {
  const raw = input[key];
  if (raw === undefined) return DEFAULT_ANCHOR;
  if (typeof raw !== 'string' || !ANCHORS.includes(raw)) {
    throw new RecipeError('field', `${key} must be one of ${ANCHORS.join('|')}`);
  }
  return raw;
}

function readOptions(input) {
  const raw = input.options;
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new RecipeError('field', 'options must be an array of strings');
  if (raw.length > LIMITS.optionsMax) {
    throw new RecipeError('field', `options has too many tokens (limit ${LIMITS.optionsMax})`);
  }
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const token = raw[i];
    if (typeof token !== 'string') {
      throw new RecipeError('field', `options[${i}] must be a string`);
    }
    if (token.length === 0) throw new RecipeError('field', `options[${i}] must not be empty`);
    if (/[\r\n\0]/.test(token)) {
      throw new RecipeError('field', `options[${i}] contains a control character`);
    }
    if (!isWellFormed(token)) throw new RecipeError('field', `options[${i}] is not well-formed text`);
    if (byteLength(token) > LIMITS.optionTokenBytes) {
      throw new RecipeError('field', `options[${i}] is too long (limit ${LIMITS.optionTokenBytes} bytes)`);
    }
    out.push(token);
  }
  return out;
}

function readFlags(input) {
  const raw = input.flags;
  if (raw === undefined) return '';
  if (typeof raw !== 'string') throw new RecipeError('field', 'flags must be a string');
  const cleaned = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (!isWellFormed(cleaned)) throw new RecipeError('field', 'flags is not well-formed text');
  if (byteLength(cleaned) > LIMITS.flagsBytes) {
    throw new RecipeError('field', `flags is too long (limit ${LIMITS.flagsBytes} bytes)`);
  }
  return cleaned.trim();
}

// Optional ASCII-art provenance metadata: `{ source, style }`.
// `source` is the plain text the art was generated from (LF-normalized, trimmed,
// max 8192 bytes, no C0/C1 controls other than tab/LF); `style` is one of
// auto|block|classic|compact|mini.
function readArt(input) {
  const raw = input.art;
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new RecipeError('field', 'art must be an object with source and style');
  }
  if (typeof raw.source !== 'string') throw new RecipeError('field', 'art.source must be a string');
  if (!isWellFormed(raw.source)) throw new RecipeError('field', 'art.source is not well-formed text');
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(raw.source)) {
    throw new RecipeError('field', 'art.source contains a control character');
  }
  const source = raw.source.replace(/\r\n?/g, '\n').trim();
  if (!source) throw new RecipeError('field', 'art.source must not be empty');
  if (byteLength(source) > LIMITS.textBytes) {
    throw new RecipeError('too-big', `art.source is too large (${byteLength(source)} bytes; limit ${LIMITS.textBytes})`);
  }
  if (typeof raw.style !== 'string') {
    throw new RecipeError('field', `art.style must be one of ${ART_STYLES.join('|')}`);
  }
  const style = raw.style.trim();
  if (!ART_STYLES.includes(style)) {
    throw new RecipeError('field', `art.style must be one of ${ART_STYLES.join('|')}`);
  }
  return { source, style };
}

/**
 * Validate and normalize a recipe. Throws RecipeError on invalid input.
 * Key insertion order of the returned object is the canonical JSON order.
 */
export function normalizeRecipe(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new RecipeError('schema', 'recipe must be an object');
  }
  if (input.v !== undefined && input.v !== null && input.v !== 1) {
    throw new RecipeError('version', `unsupported recipe version: ${String(input.v)}`);
  }
  if (typeof input.effect !== 'string' || !EFFECT_RE.test(input.effect.trim().toLowerCase())) {
    throw new RecipeError('field', 'effect must be a lowercase effect id');
  }
  const effect = input.effect.trim().toLowerCase();

  let text = input.text;
  if (text === undefined || text === null) text = '';
  if (typeof text !== 'string') throw new RecipeError('field', 'text must be a string');
  if (!isWellFormed(text)) throw new RecipeError('field', 'text contains an unpaired surrogate');
  if (byteLength(text) > LIMITS.textBytes) {
    throw new RecipeError('too-big', `text is too large (${byteLength(text)} bytes; limit ${LIMITS.textBytes})`);
  }

  const title = sanitizeTitle(input.title === undefined || input.title === null ? '' : input.title);
  if (input.title !== undefined && input.title !== null && typeof input.title !== 'string') {
    throw new RecipeError('field', 'title must be a string');
  }

  const recipe = {
    v: LIMITS.schemaVersion,
    effect,
    title,
    text,
    seed: readSeed(input),
    fps: readInt(input, 'fps', LIMITS.fpsMin, LIMITS.fpsMax, RECIPE_DEFAULTS.fps),
    cols: readInt(input, 'cols', LIMITS.colsMin, LIMITS.colsMax, RECIPE_DEFAULTS.cols),
    rows: readInt(input, 'rows', LIMITS.rowsMin, LIMITS.rowsMax, RECIPE_DEFAULTS.rows),
    max_frames: readInt(input, 'max_frames', LIMITS.maxFramesMin, LIMITS.maxFramesMax, RECIPE_DEFAULTS.max_frames),
    no_color: readBoolean(input, 'no_color', RECIPE_DEFAULTS.no_color),
    wrap_text: readBoolean(input, 'wrap_text', RECIPE_DEFAULTS.wrap_text),
    xterm_colors: readBoolean(input, 'xterm_colors', RECIPE_DEFAULTS.xterm_colors),
    anchor_canvas: readAnchor(input, 'anchor_canvas'),
    anchor_text: readAnchor(input, 'anchor_text'),
    options: readOptions(input),
  };
  const flags = readFlags(input);
  if (flags) recipe.flags = flags;
  const art = readArt(input);
  if (art) recipe.art = art;
  return recipe;
}

export function validateRecipe(input) {
  try {
    normalizeRecipe(input);
    return { ok: true, errors: [] };
  } catch (err) {
    return { ok: false, errors: [err && err.message ? err.message : String(err)] };
  }
}

/** Canonical JSON: stable key order, no insignificant whitespace. */
export function canonicalJson(input) {
  return JSON.stringify(normalizeRecipe(input));
}

/** Plain source text for a recipe (art provenance when present, else the rendered text). */
export function recipeSourceText(input) {
  const r = normalizeRecipe(input);
  return r.art ? r.art.source : r.text;
}

/** Map a recipe to the ttfx-bridge request object (seed stays a decimal string). */
export function recipeToRequest(input) {
  const r = normalizeRecipe(input);
  return {
    effect: r.effect,
    input: r.text,
    options: r.options.slice(),
    seed: r.seed,
    cols: r.cols,
    rows: r.rows,
    fps: r.fps,
    max_frames: r.max_frames,
    no_color: r.no_color,
    wrap_text: r.wrap_text,
    xterm_colors: r.xterm_colors,
    anchor_canvas: r.anchor_canvas,
    anchor_text: r.anchor_text,
  };
}

// ---------------------------------------------------------------------------
// base64url + deflate helpers (browser + Node globals only)

function bytesToBinary(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return bin;
}

function b64urlEncode(bytes) {
  return btoa(bytesToBinary(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlDecode(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) {
    throw new RecipeError('payload', 'recipe payload contains invalid characters');
  }
  if (text.length === 0) throw new RecipeError('payload', 'recipe payload is empty');
  if (text.length % 4 === 1) throw new RecipeError('payload', 'recipe payload has an invalid length');
  const pad = text.length % 4 === 0 ? '' : '='.repeat(4 - (text.length % 4));
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + pad;
  let bin;
  try {
    bin = atob(b64);
  } catch {
    throw new RecipeError('payload', 'recipe payload is not valid base64url');
  }
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deflateRaw(bytes) {
  const cs = new CompressionStream('deflate-raw');
  const responsePromise = new Response(cs.readable).arrayBuffer();
  const writer = cs.writable.getWriter();
  await writer.write(bytes);
  await writer.close();
  return new Uint8Array(await responsePromise);
}

async function inflateRawCapped(bytes, maxBytes) {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const writePromise = (async () => {
    try {
      await writer.write(bytes);
      await writer.close();
    } catch {
      // The read side surfaces malformed-stream errors; swallow the write side.
    }
  })();
  const reader = ds.readable.getReader();
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        try { await reader.cancel(); } catch { /* ignore */ }
        throw new RecipeError('too-big', `recipe payload expands beyond ${maxBytes} bytes`);
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof RecipeError) throw err;
    throw new RecipeError('payload', 'compressed recipe payload is corrupt');
  } finally {
    await writePromise;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function decodeUtf8Strict(bytes) {
  try {
    return strictDecoder.decode(bytes);
  } catch {
    throw new RecipeError('payload', 'recipe payload is not valid UTF-8');
  }
}

// ---------------------------------------------------------------------------
// Fragment codec

/** Encode a recipe to a URL fragment string including the leading `#`, e.g. `#r=1z....`. */
export async function encodeRecipe(input) {
  const recipe = normalizeRecipe(input);
  const json = JSON.stringify(recipe);
  const bytes = encoder.encode(json);
  let codec = '1j';
  let payloadBytes = bytes;
  if (typeof CompressionStream === 'function') {
    try {
      payloadBytes = await deflateRaw(bytes);
      codec = '1z';
    } catch (err) {
      if (err instanceof RecipeError) throw err;
      codec = '1j';
      payloadBytes = bytes;
    }
  }
  const fragment = 'r=' + codec + '.' + b64urlEncode(payloadBytes);
  if (fragment.length > LIMITS.encodedMax) {
    throw new RecipeError('too-big', `recipe link is too large (${fragment.length} chars; limit ${LIMITS.encodedMax}); shorten the text or options`);
  }
  return '#' + fragment;
}

/** Decode a recipe from a fragment, `r=...`, full URL with fragment, or payload string. */
export async function decodeRecipe(input) {
  if (typeof input !== 'string') throw new RecipeError('fragment', 'recipe link must be a string');
  let s = input.trim();
  const hashAt = s.indexOf('#');
  if (hashAt >= 0) s = s.slice(hashAt + 1);
  if (s.startsWith('?')) s = s.slice(1);
  if (s.startsWith('r=')) s = s.slice(2);
  if (!s) throw new RecipeError('fragment', 'no recipe in link');
  if (s.length > LIMITS.encodedMax) {
    throw new RecipeError('too-big', `recipe link is too large (${s.length} chars; limit ${LIMITS.encodedMax})`);
  }
  const dot = s.indexOf('.');
  if (dot <= 0 || dot === s.length - 1) throw new RecipeError('fragment', 'recipe link is malformed');
  const codec = s.slice(0, dot);
  const payload = s.slice(dot + 1);
  if (codec !== '1z' && codec !== '1j') {
    throw new RecipeError('fragment', `unsupported recipe codec or version: ${codec}`);
  }
  if (payload.length > LIMITS.encodedMax) {
    throw new RecipeError('too-big', 'recipe payload is too large');
  }
  const raw = b64urlDecode(payload);
  let bytes;
  if (codec === '1j') {
    if (raw.length > LIMITS.decodedMax) {
      throw new RecipeError('too-big', `recipe JSON exceeds ${LIMITS.decodedMax} bytes`);
    }
    bytes = raw;
  } else {
    if (typeof DecompressionStream !== 'function') {
      throw new RecipeError('codec', 'this browser cannot decode compressed recipe links');
    }
    bytes = await inflateRawCapped(raw, LIMITS.decodedMax);
  }
  if (bytes.length > LIMITS.decodedMax) {
    throw new RecipeError('too-big', `recipe JSON exceeds ${LIMITS.decodedMax} bytes`);
  }
  const json = decodeUtf8Strict(bytes);
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new RecipeError('json', 'recipe payload is not valid JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new RecipeError('schema', 'recipe JSON must be an object');
  }
  if (parsed.v !== 1) {
    throw new RecipeError('version', `unsupported recipe version: ${String(parsed.v)}`);
  }
  try {
    return normalizeRecipe(parsed);
  } catch (err) {
    if (err instanceof RecipeError) throw err;
    throw new RecipeError('schema', err && err.message ? err.message : 'invalid recipe');
  }
}

// ---------------------------------------------------------------------------
// CLI command + embed snippet + shell tokenizer

/** POSIX single-quote a token for sh. */
export function shellQuote(value) {
  const s = String(value);
  if (s.length > 0 && /^[A-Za-z0-9_@%+=:,./-]+$/.test(s)) return s;
  return "'" + s.replace(/'/g, "'\\''") + "'";
}

function singleQuoteAlways(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'";
}

/**
 * Exact, shell-safe native CLI command for a recipe.
 * `printf %s <text> | ttfx --seed S --canvas-width C --canvas-height R
 *   --frame-rate F [--max-frames N] --virtual-clock [--no-color] [--wrap-text]
 *   [--xterm-colors] --anchor-canvas A --anchor-text A <effect> <options...>`
 */
export function cliCommand(input, opts = {}) {
  const r = normalizeRecipe(input);
  const binary = typeof opts.binary === 'string' && opts.binary.trim() ? opts.binary.trim() : 'ttfx';
  const parts = [
    'printf',
    '%s',
    singleQuoteAlways(r.text),
    '|',
    binary,
    '--seed',
    r.seed,
    '--canvas-width',
    String(r.cols),
    '--canvas-height',
    String(r.rows),
    '--frame-rate',
    String(r.fps),
  ];
  if (r.max_frames > 0) parts.push('--max-frames', String(r.max_frames));
  parts.push('--virtual-clock');
  if (r.no_color) parts.push('--no-color');
  if (r.wrap_text) parts.push('--wrap-text');
  if (r.xterm_colors) parts.push('--xterm-colors');
  parts.push('--anchor-canvas', r.anchor_canvas, '--anchor-text', r.anchor_text, r.effect);
  for (const token of r.options) parts.push(shellQuote(token));
  return parts.join(' ');
}

function htmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function resolveEmbedUrl(fragment, baseUrl) {
  if (!baseUrl) return 'embed.html' + fragment;
  try {
    const base = new URL(baseUrl);
    return new URL('embed.html', base).href + fragment;
  } catch {
    const cut = baseUrl.split(/[?#]/)[0];
    const slash = cut.lastIndexOf('/');
    return (slash >= 0 ? cut.slice(0, slash + 1) : '') + 'embed.html' + fragment;
  }
}

/**
 * Build a copy-paste iframe embed snippet for a recipe. Async (encodes the fragment).
 * Chrome (title/header/footer) is disabled by default (`?chrome=0`) so the
 * terminal stage gets the full iframe height and stays readable at 640×384.
 * Pass `{ chrome: true }` to keep the embed chrome.
 */
export async function embedSnippet(input, opts = {}) {
  const r = normalizeRecipe(input);
  const fragment = await encodeRecipe(r);
  const baseUrl = resolveEmbedUrl(fragment, opts.baseUrl);
  const hashAt = baseUrl.indexOf('#');
  const beforeHash = hashAt >= 0 ? baseUrl.slice(0, hashAt) : baseUrl;
  const hash = hashAt >= 0 ? baseUrl.slice(hashAt) : fragment;
  const url = opts.chrome === true
    ? beforeHash + hash
    : beforeHash + (beforeHash.includes('?') ? '&' : '?') + 'chrome=0' + hash;
  const width = Number.isInteger(opts.width) && opts.width >= 200 ? opts.width : 640;
  const natural = Math.round((width * (r.rows * 1.2)) / (r.cols * 0.6));
  const minDefaultHeight = opts.chrome === true ? 140 : 420;
  const height = Number.isInteger(opts.height) && opts.height >= 100
    ? opts.height
    : Math.max(minDefaultHeight, Math.min(900, natural));
  const title = sanitizeTitle(r.title || r.effect) || 'ttfx effect';
  return `<iframe src="${htmlAttr(url)}" title="${htmlAttr(title)}" width="${width}" height="${height}" loading="lazy" allow="fullscreen" style="border:0;max-width:100%"></iframe>`;
}

/**
 * Shell-like tokenizer for the playground's extra CLI flags input.
 * Supports single quotes (literal), double quotes (backslash escapes " \ $ `),
 * and backslash escaping outside quotes. Throws RecipeError on unterminated quotes.
 */
export function tokenizeShell(input) {
  if (typeof input !== 'string') throw new RecipeError('flags', 'flags must be a string');
  const tokens = [];
  let cur = '';
  let has = false;
  let state = 'normal';
  let quoteStart = -1;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (state === 'single') {
      if (ch === "'") {
        state = 'normal';
      } else {
        cur += ch;
      }
      continue;
    }
    if (state === 'double') {
      if (ch === '"') {
        state = 'normal';
      } else if (ch === '\\' && i + 1 < input.length && '"\\$`'.includes(input[i + 1])) {
        i++;
        cur += input[i];
      } else {
        cur += ch;
      }
      continue;
    }
    if (ch === "'") {
      state = 'single';
      has = true;
      quoteStart = i;
    } else if (ch === '"') {
      state = 'double';
      has = true;
      quoteStart = i;
    } else if (ch === '\\') {
      if (i + 1 < input.length) {
        i++;
        cur += input[i];
      } else {
        cur += '\\';
      }
      has = true;
    } else if (/\s/.test(ch)) {
      if (has) {
        tokens.push(cur);
        cur = '';
        has = false;
      }
    } else {
      cur += ch;
      has = true;
    }
  }
  if (state !== 'normal') {
    const kind = state === 'single' ? 'single' : 'double';
    throw new RecipeError('flags', `unterminated ${kind} quote in extra flags (started at character ${quoteStart + 1})`);
  }
  if (has) tokens.push(cur);
  return tokens;
}
