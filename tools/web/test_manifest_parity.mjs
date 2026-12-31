#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Node 18+ ESM parity check: every manifest default, manifest preset, gallery
// item and the featured gallery entry rendered by the wasm bridge must match
// the native CLI byte-for-byte. No npm dependencies.
//   node tools/web/test_manifest_parity.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadEngine } from '../../web/site/assets/ttfx-bridge.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const WASM_PATH = path.join(ROOT, 'web/site/assets/ttfx_web.wasm');
const NATIVE_PATH = path.join(ROOT, 'target/ttfx-blood');
const EFFECTS_PATH = path.join(ROOT, 'web/site/data/effects.json');
const GALLERY_PATH = path.join(ROOT, 'web/site/data/gallery.json');

const MAX_FRAMES = 8;
const TIMEOUT_MS = 15000;
const MAX_BUFFER = 256 * 1024 * 1024;

function ensureNative() {
  if (fs.existsSync(NATIVE_PATH)) return;
  const env = { ...process.env };
  if (!env.BLOOD_CC && fs.existsSync('/mnt/development/gk-review/bv-bin/clang')) {
    env.BLOOD_CC = '/mnt/development/gk-review/bv-bin/clang';
  }
  let want = null;
  try {
    const lock = fs.readFileSync(path.join(ROOT, 'package.lock'), 'utf8');
    const m = /refs\/tags\/v([0-9][0-9.]*)/.exec(lock);
    if (m) want = m[1];
  } catch { /* package.lock is optional for ad-hoc runs */ }
  const ver = spawnSync('blood', ['--version'], { env, encoding: 'utf8' });
  const isPinned = ver.status === 0 && (!want || (ver.stdout || '').startsWith(`blood ${want}`));
  if (!isPinned && want) {
    const toolchain = `/mnt/development/blood-${want}-toolchain`;
    if (fs.existsSync(toolchain)) env.PATH = `${toolchain}:${env.PATH || ''}`;
  }
  fs.mkdirSync(path.dirname(NATIVE_PATH), { recursive: true });
  const built = spawnSync(
    'blood',
    ['build', 'ttfx_cli.main', '--release', '--opt', '3', '--lto', 'full', '-o', NATIVE_PATH],
    { cwd: ROOT, env, encoding: 'utf8' },
  );
  if (built.status !== 0) {
    throw new Error(`failed to build native ttfx: ${built.stderr || built.stdout || built.error}`);
  }
}

function buildCases() {
  const manifest = JSON.parse(fs.readFileSync(EFFECTS_PATH, 'utf8'));
  const gallery = JSON.parse(fs.readFileSync(GALLERY_PATH, 'utf8'));
  const cases = [];

  for (const effect of manifest.effects) {
    cases.push({ label: `${effect.id}/default`, effect: effect.id, spec: effect.default });
  }
  for (const effect of manifest.effects) {
    for (const preset of effect.presets) {
      cases.push({
        label: `${effect.id}/${preset.name}`,
        effect: effect.id,
        spec: preset,
      });
    }
  }
  for (const item of gallery.items) {
    cases.push({
      label: `gallery/${item.id}`,
      effect: item.effect,
      spec: item,
    });
  }
  cases.push({
    label: 'gallery/featured',
    effect: gallery.featured.effect,
    spec: gallery.featured,
  });
  return cases;
}

function makeRequest(effectId, spec) {
  return {
    effect: effectId,
    input: spec.text,
    options: Array.isArray(spec.options) ? [...spec.options] : [],
    seed: String(spec.seed),
    cols: spec.cols,
    rows: spec.rows,
    fps: spec.fps,
    max_frames: MAX_FRAMES,
    no_color: false,
    wrap_text: false,
    xterm_colors: false,
    anchor_canvas: 'sw',
    anchor_text: 'sw',
  };
}

function nativeArgs(req) {
  return [
    '--seed', req.seed,
    '--canvas-width', String(req.cols),
    '--canvas-height', String(req.rows),
    '--frame-rate', String(req.fps),
    '--max-frames', String(req.max_frames),
    '--virtual-clock',
    '--parity-dump',
    req.effect,
    ...req.options,
  ];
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

function runNativeParity(req, env) {
  const res = spawnSync(NATIVE_PATH, nativeArgs(req), {
    cwd: ROOT,
    input: req.input,
    env,
    timeout: TIMEOUT_MS,
    killSignal: 'SIGKILL',
    maxBuffer: MAX_BUFFER,
  });
  if (res.error) {
    if (res.error.code === 'ETIMEDOUT') {
      throw new Error(`native timed out after ${TIMEOUT_MS / 1000}s`);
    }
    throw new Error(`native spawn failed: ${res.error.message || res.error}`);
  }
  if (res.status !== 0) {
    const stderr = (res.stderr || Buffer.alloc(0)).toString('utf8').trim().slice(0, 400);
    throw new Error(`native exit=${res.status}${res.signal ? ` signal=${res.signal}` : ''}${stderr ? ` stderr=${stderr}` : ''}`);
  }
  const frames = parseParityOutput(res.stdout);
  const m = /frames=(\d+)/.exec((res.stderr || Buffer.alloc(0)).toString('utf8'));
  if (!m) throw new Error('native stderr missing frames=');
  assert.equal(Number(m[1]), frames.length, 'native stderr frame count matches stdout');
  return frames;
}

function compareFrames(webFrames, nativeFrames) {
  const webBufs = webFrames.map((frame) => Buffer.from(frame, 'utf8'));
  const min = Math.min(webBufs.length, nativeFrames.length);
  for (let i = 0; i < min; i++) {
    if (!webBufs[i].equals(nativeFrames[i])) {
      const a = webBufs[i];
      const b = nativeFrames[i];
      const n = Math.min(a.length, b.length);
      let offset = 0;
      while (offset < n && a[offset] === b[offset]) offset++;
      const aByte = offset < a.length ? `0x${a[offset].toString(16).padStart(2, '0')}` : 'EOF';
      const bByte = offset < b.length ? `0x${b[offset].toString(16).padStart(2, '0')}` : 'EOF';
      return (
        `first difference: frame=${i} webLen=${a.length} nativeLen=${b.length} ` +
        `byte=${offset} web=${aByte} native=${bByte}`
      );
    }
  }
  if (webBufs.length !== nativeFrames.length) {
    return (
      `frame count mismatch: web=${webBufs.length} native=${nativeFrames.length} ` +
      `(first extra index=${min})`
    );
  }
  return null;
}

async function main() {
  if (!fs.existsSync(WASM_PATH)) {
    throw new Error(`missing ${WASM_PATH}; run bash tools/web/build_wasm.sh first`);
  }
  ensureNative();

  const cases = buildCases();
  const expectedTotal = 39 + 84 + 15 + 1;
  if (cases.length !== expectedTotal) {
    throw new Error(`expected ${expectedTotal} manifest parity cases, built ${cases.length}`);
  }

  const wasmBytes = fs.readFileSync(WASM_PATH);
  const engine = await loadEngine({ wasmBytes });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ttfx-manifest-parity-'));
  const baseEnv = { ...process.env };
  baseEnv.HOME = tmpDir;
  baseEnv.TMPDIR = tmpDir;
  baseEnv.TMP = tmpDir;
  baseEnv.TEMP = tmpDir;
  baseEnv.TERM = 'xterm-256color';
  delete baseEnv.NO_COLOR;
  delete baseEnv.TTFX_REDUCED_MOTION;
  delete baseEnv.FORCE_COLOR;

  const failures = [];
  try {
    for (let i = 0; i < cases.length; i++) {
      const { label, effect, spec } = cases[i];
      const index = String(i + 1).padStart(3, '0');
      let detail = null;
      try {
        const req = makeRequest(effect, spec);
        const rendered = engine.renderAll(req);
        const env = {
          ...baseEnv,
          COLUMNS: String(req.cols),
          LINES: String(req.rows),
        };
        const nativeFrames = runNativeParity(req, env);
        detail = compareFrames(rendered.frames, nativeFrames);
      } catch (err) {
        detail = `error: ${(err && err.message) || err}`;
      }

      if (detail) {
        failures.push({ label, detail });
        console.log(`[${index}/${cases.length}] FAIL ${label} -- ${detail}`);
      } else {
        console.log(`[${index}/${cases.length}] ok ${label}`);
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  if (failures.length > 0) {
    console.error(`\nFAILED: ${failures.length} of ${cases.length} manifest parity case(s) failed`);
    for (const { label, detail } of failures) {
      console.error(`  - ${label}: ${detail}`);
    }
    process.exit(1);
  }
  const total = cases.length;
  console.log(`\nOK: ${total}/${total} manifest parity cases matched native frames byte-for-byte`);
}

main().catch((err) => {
  console.error(`manifest parity error: ${(err && err.stack) || err}`);
  process.exit(1);
});
