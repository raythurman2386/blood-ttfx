#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Deterministically regenerate the web manifest and gallery example text as
// fitted ASCII/block banner art using the real WASM Blood generator.
//
// Usage:
//   node tools/webgen/bannerize_examples.mjs           # write data files
//   node tools/webgen/bannerize_examples.mjs --check   # exit 1 if stale
//
// The featured gallery entry (Ravenwood) is curated character art and is left
// untouched.  Every other default, preset and gallery item is rendered from a
// plain source phrase with `engine.banner(source, { style, maxCols, maxRows })`
// (caps 76x12) and stores provenance as `art: { source, style }`.  Curated
// source overrides below are authoritative (they win over stored provenance so
// reruns apply revisions deterministically), and curated option overrides are
// reapplied on every run.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEngine } from '../../web/site/assets/ttfx-bridge.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const EFFECTS_PATH = path.join(ROOT, 'web/site/data/effects.json');
const GALLERY_PATH = path.join(ROOT, 'web/site/data/gallery.json');
const WASM_PATH = path.join(ROOT, 'web/site/assets/ttfx_web.wasm');

const MAX_COLS = 76;
const MAX_ROWS = 12;
const REQUEST_STYLES = ['auto', 'block', 'classic', 'compact', 'mini'];
const ACTUAL_STYLES = ['block', 'classic', 'compact', 'mini'];

// Curated source overrides.  Keys are stable case labels:
// "<effect>/default", "<effect>/<preset>", "gallery/<item-id>".  Every entry
// here is chosen to fit bold `block` art within 76x12 and to keep the corpus
// distinct: short semantic phrases replace weak mini/compact art, awkward
// decorative strings, and preset/gallery repeats of their default phrase.
// Curated sources are authoritative over existing `art.source` so reruns stay
// deterministic and idempotent.
const CURATED_SOURCES = new Map([
  // highlight / wipe
  ['highlight/default', 'HIGHLIGHT'],
  ['highlight/artery', 'ARTERY'],
  ['highlight/scan', 'LIGHT SCAN'],
  ['wipe/default', 'ONE LINE'],
  ['wipe/curtain', 'CURTAIN CALL'],
  // colorshift
  ['colorshift/default', 'RED SHIFT'],
  ['colorshift/blood-red', 'BLOOD RED'],
  ['colorshift/aurora', 'AURORA NIGHT'],
  // randomsequence / expand / scattered / waves / middleout / pour / sweep
  ['randomsequence/fast-static', 'FAST STATIC'],
  ['expand/default', 'EXPAND'],
  ['expand/slow-bloom', 'SLOW BLOOM'],
  ['scattered/drift', 'DRIFT APART'],
  ['waves/tide', 'HIGH TIDE'],
  ['middleout/horizontal', 'WIDE OPEN'],
  ['pour/down', 'DOWNPOUR'],
  ['sweep/double-pass', 'DOUBLE SWEEP'],
  // decrypt / pulse / beams / binarypath / blackhole
  ['decrypt/default', 'DECRYPT'],
  ['decrypt/green-code', 'GREEN CIPHER'],
  ['decrypt/red-alert', 'RED ALERT'],
  ['pulse/arterial', 'ARTERIAL'],
  ['beams/scanlines', 'SCAN LINES'],
  ['binarypath/green-bits', 'GREEN BITS'],
  ['blackhole/event-horizon', 'BLACK HOLE'],
  // blooddrip / bouncyballs / bubbles / burn / crumble / errorcorrect
  ['blooddrip/default', 'BLOOD IN'],
  ['blooddrip/slow-bleed', 'SLOW BLEED'],
  ['blooddrip/stigmata', 'STIGMATA'],
  ['bouncyballs/rubber', 'RUBBER BOUNCE'],
  ['bubbles/soda', 'SODA POP'],
  ['burn/ember', 'EMBER GLOW'],
  ['crumble/dust', 'FALL TO DUST'],
  ['errorcorrect/default', 'ERROR CORRECT'],
  ['errorcorrect/parity', 'PARITY CHECK'],
  // fireworks / laseretch / matrix / orbittingvolley / overflow / print / rain
  ['fireworks/finale', 'FIREWORKS FINALE'],
  ['laseretch/red-laser', 'RED LASER'],
  ['matrix/default', 'MATRIX'],
  ['matrix/green-code', 'WHITE RABBIT'],
  ['orbittingvolley/four-corners', 'FOUR CORNERS'],
  ['overflow/spill', 'SPILL OUT'],
  ['print/dot-matrix', 'DOT MATRIX'],
  ['rain/blue-rain', 'BLUE RAIN'],
  // rings / slice / slide / spray / spotlights / swarm
  ['rings/slow-spin', 'SLOW SPIN'],
  ['slice/diagonal', 'DIAGONAL SLICE'],
  ['slide/rows', 'ROW SLIDE'],
  ['spray/from-west', 'FROM THE WEST'],
  ['spotlights/trio', 'THREE BEAMS'],
  ['swarm/red-swarm', 'RED SWARM'],
  // synthgrid / thunderstorm / unstable / vhstape / smoke
  ['synthgrid/neon-grid', 'NEON GRID'],
  ['synthgrid/red-grid', 'RED GRID'],
  ['thunderstorm/default', 'THUNDER'],
  ['thunderstorm/night-storm', 'NIGHT STORM'],
  ['thunderstorm/blood-storm', 'BLOOD STORM'],
  ['unstable/default', 'UNSTABLE'],
  ['unstable/red-shift', 'BREAK APART'],
  ['vhstape/default', 'TRACKING'],
  ['vhstape/tracking', 'TRACKING ERROR'],
  ['smoke/rising', 'RISING SMOKE'],
  // gallery
  ['gallery/colorshift-banner', 'COLOR SHIFT'],
  ['gallery/matrix-rain', 'WAKE UP NEO'],
  ['gallery/blooddrip-machine', 'BLOOD MACHINE'],
  ['gallery/laseretch-sigil', 'LASER SIGIL'],
  ['gallery/synthgrid-horizon', 'SYNTH HORIZON'],
  ['gallery/rain-fall', 'COLD RAIN'],
  ['gallery/fireworks-finale', 'GRAND FINALE'],
  ['gallery/smoke-rising', 'SMOKE RISING'],
  ['gallery/spotlights-stage', 'STAGE LIGHT'],
  ['gallery/pulse-arterial', 'PULSE ARTERIAL'],
]);

// Curated requested styles.  Any label in CURATED_SOURCES defaults to `block`;
// use this map only when a curated source should request another style.
const CURATED_STYLES = new Map([
  ['gallery/colorshift-banner', 'block'],
]);

// Curated deterministic option overrides.  Full token arrays replace the
// manifest value on every run; non-listed examples keep their stored options.
const CURATED_OPTIONS = new Map([
  // `algorithm` is the only etch pattern that animates; the upstream group
  // branch (`row_top_to_bottom`) emits a single blank frame.
  ['laseretch/scanline', [
    '--etch-pattern', 'algorithm',
    '--etch-speed', '4',
    '--etch-delay', '0',
    '--cool-gradient-stops', '2dd4bf', 'e8d5b7',
    '--laser-gradient-stops', '4ade80', 'f8c86c',
    '--spark-gradient-stops', 'ffffff', '4ade80',
    '--spark-cooling-frames', '6',
    '--final-gradient-stops', '4ade80', '2dd4bf',
    '--final-gradient-direction', 'horizontal',
  ]],
  // Swarm examples complete naturally well under the recipe/WASM 3000-frame
  // cap while keeping their palettes and coordination/structure.
  ['swarm/default', [
    '--swarm-size', '0.22',
  ]],
  ['swarm/red-swarm', [
    '--base-color', '31a0d4', 'e8d5b7',
    '--flash-color', 'f2ea79',
    '--swarm-size', '0.16',
    '--swarm-coordination', '0.85',
    '--swarm-area-count-range', '2-4',
    '--final-gradient-stops', 'dc1f3a', 'ff9048', 'e8d5b7',
    '--final-gradient-steps', '12',
    '--final-gradient-direction', 'horizontal',
  ]],
  ['swarm/ember', [
    '--base-color', 'ff4258', 'ff9048',
    '--flash-color', 'ffffff',
    '--swarm-size', '0.12',
    '--swarm-coordination', '0.65',
    '--swarm-area-count-range', '1-3',
    '--final-gradient-stops', 'ff4258', 'e8d5b7',
    '--final-gradient-direction', 'radial',
  ]],
]);

const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
const ART_CHAR_RE = /^[\x20-\x7e\n\u2500-\u257f\u2580-\u259f]*$/;
const MESSAGE_TOKEN_RE = /^(?:(?:auto )?fallback to (?:block|classic|compact|mini)|wrapped|scaled 2x)$/;

function deriveSource(text) {
  const normalized = String(text == null ? '' : text).normalize('NFKC').replace(/\r\n?/g, '\n');
  const kept = [];
  for (const rawLine of normalized.split('\n')) {
    const cleaned = rawLine
      .replace(/[^\x20-\x7e]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) continue;
    // Drop decorative-only lines (e.g. "~~~~~~~~", "<----->", "◆ ◆ ◆").
    if (!/[A-Za-z0-9]/.test(cleaned)) continue;
    kept.push(cleaned);
  }
  return kept.join(' ').replace(/\s+/g, ' ').trim();
}

function validateSource(errors, label, source, style) {
  if (typeof source !== 'string' || !source.trim()) {
    errors.push(`${label}: art source is empty`);
  } else {
    if (CONTROL_RE.test(source)) errors.push(`${label}: art source contains control characters`);
    if (!/^[\x20-\x7e\n\t]*$/.test(source)) errors.push(`${label}: art source must be printable ASCII`);
    if (Buffer.byteLength(source, 'utf8') > 8192) errors.push(`${label}: art source exceeds 8192 bytes`);
  }
  if (!REQUEST_STYLES.includes(style)) errors.push(`${label}: invalid requested style ${JSON.stringify(style)}`);
}

function validateResult(errors, label, res, spec) {
  if (!res || typeof res !== 'object') {
    errors.push(`${label}: generator returned no result`);
    return;
  }
  if (res.ok !== true) errors.push(`${label}: result ok=${res.ok} (${res.message || 'no message'})`);
  if (res.fallback !== false) errors.push(`${label}: result fell back to plain text (${res.message || ''})`);
  if (!ACTUAL_STYLES.includes(res.style)) {
    errors.push(`${label}: result style ${JSON.stringify(res.style)} is not fitted art`);
  }
  if (!(Number.isInteger(res.width) && res.width > 0 && res.width <= MAX_COLS)) {
    errors.push(`${label}: width ${res.width} outside 1..${MAX_COLS}`);
  }
  if (!(Number.isInteger(res.height) && res.height > 0 && res.height <= MAX_ROWS)) {
    errors.push(`${label}: height ${res.height} outside 1..${MAX_ROWS}`);
  }
  if (typeof spec.cols === 'number' && res.width > spec.cols) {
    errors.push(`${label}: width ${res.width} exceeds canvas cols=${spec.cols}`);
  }
  if (typeof spec.rows === 'number' && res.height > spec.rows) {
    errors.push(`${label}: height ${res.height} exceeds canvas rows=${spec.rows}`);
  }
  if (typeof res.message !== 'string') {
    errors.push(`${label}: result message is not a string`);
  } else if (res.message) {
    for (const token of res.message.split('; ')) {
      if (!MESSAGE_TOKEN_RE.test(token)) errors.push(`${label}: unexpected generator message ${JSON.stringify(res.message)}`);
    }
  }
  if (typeof res.text !== 'string' || res.text.length === 0) {
    errors.push(`${label}: result text is empty`);
  } else {
    if (CONTROL_RE.test(res.text) || res.text.includes('\t')) {
      errors.push(`${label}: result text contains unsupported control characters`);
    }
    if (!ART_CHAR_RE.test(res.text)) {
      errors.push(`${label}: result text contains unexpected characters`);
    }
    const lines = res.text.split('\n');
    if (lines.length !== res.height) {
      errors.push(`${label}: text has ${lines.length} lines but height=${res.height}`);
    }
    let maxWidth = 0;
    for (const line of lines) {
      const width = Array.from(line).length;
      if (width > maxWidth) maxWidth = width;
    }
    if (maxWidth !== res.width) {
      errors.push(`${label}: text max width ${maxWidth} != reported width ${res.width}`);
    }
    if (lines.every((line) => !line.trim())) errors.push(`${label}: result text has no visible art`);
  }
}

async function generateCase(engine, label, spec, kind, errors, stats) {
  let prevArt = null;
  if (spec.art !== undefined) {
    if (!spec.art || typeof spec.art !== 'object' || Array.isArray(spec.art)) {
      errors.push(`${label}: existing art must be an object with source and style`);
    } else {
      prevArt = spec.art;
    }
  }

  const curatedOptions = CURATED_OPTIONS.get(label);
  if (curatedOptions) {
    if (!Array.isArray(spec.options) || JSON.stringify(spec.options) !== JSON.stringify(curatedOptions)) {
      spec.options = curatedOptions.slice();
      stats.optionsChanged += 1;
    }
  }

  const curatedSource = CURATED_SOURCES.get(label);
  const source = curatedSource ?? (prevArt ? prevArt.source : deriveSource(spec.text));
  const requestedStyle = CURATED_STYLES.get(label) ??
    (curatedSource !== undefined ? 'block' : (prevArt ? prevArt.style : 'auto'));
  validateSource(errors, label, source, requestedStyle);
  if (!source || typeof source !== 'string' || !source.trim() || !REQUEST_STYLES.includes(requestedStyle)) {
    return;
  }

  const options = { style: requestedStyle, maxCols: MAX_COLS, maxRows: MAX_ROWS };
  const res = await engine.banner(source, options);
  const errorsBefore = errors.length;
  validateResult(errors, label, res, spec);
  if (errors.length > errorsBefore) return;

  let storedStyle;
  const pinnedByCurated = curatedSource !== undefined || CURATED_STYLES.has(label);
  if (prevArt && !pinnedByCurated) {
    // Existing non-curated provenance keeps its style so reruns stay idempotent.
    storedStyle = prevArt.style;
  } else if (res.style === requestedStyle) {
    storedStyle = requestedStyle;
  } else {
    // Prefer the concrete style that produced this text if it reproduces
    // byte-for-byte when requested explicitly; otherwise keep the request.
    const alt = await engine.banner(source, { style: res.style, maxCols: MAX_COLS, maxRows: MAX_ROWS });
    storedStyle = (alt.ok === true && alt.fallback === false && alt.style === res.style && alt.text === res.text)
      ? res.style
      : requestedStyle;
  }

  // Verify that stored provenance reproduces the stored text.
  const check = await engine.banner(source, { style: storedStyle, maxCols: MAX_COLS, maxRows: MAX_ROWS });
  if (!check.ok || check.fallback || check.text !== res.text) {
    errors.push(`${label}: stored art style ${JSON.stringify(storedStyle)} does not reproduce text`);
    return;
  }

  const beforeText = spec.text;
  spec.text = res.text;
  spec.art = { source, style: storedStyle };

  stats.kind[kind] += 1;
  stats.styles[res.style] = (stats.styles[res.style] || 0) + 1;
  if (res.width > stats.maxWidth) stats.maxWidth = res.width;
  if (res.height > stats.maxHeight) stats.maxHeight = res.height;
  if (beforeText !== res.text) stats.textChanged += 1;
  if (prevArt && (prevArt.source !== source || prevArt.style !== storedStyle)) stats.artChanged += 1;
}

function parseArgs(argv) {
  let check = false;
  for (const arg of argv) {
    if (arg === '--check') check = true;
    else if (arg === '-h' || arg === '--help') {
      console.log('usage: node tools/webgen/bannerize_examples.mjs [--check]');
      process.exit(0);
    } else {
      console.error(`error: unknown argument ${arg}`);
      process.exit(2);
    }
  }
  return { check };
}

async function main() {
  const { check } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(WASM_PATH)) {
    console.error(`error: missing ${WASM_PATH}; run bash tools/web/build_wasm.sh first`);
    process.exit(1);
  }
  const wasmBytes = fs.readFileSync(WASM_PATH);
  const engine = await loadEngine({ wasmBytes });

  const effectsRaw = fs.readFileSync(EFFECTS_PATH, 'utf8');
  const galleryRaw = fs.readFileSync(GALLERY_PATH, 'utf8');
  const manifest = JSON.parse(effectsRaw);
  const gallery = JSON.parse(galleryRaw);

  const errors = [];
  const stats = {
    kind: { default: 0, preset: 0, gallery: 0 },
    styles: { block: 0, classic: 0, compact: 0, mini: 0 },
    maxWidth: 0,
    maxHeight: 0,
    textChanged: 0,
    artChanged: 0,
    optionsChanged: 0,
  };

  if (!manifest || !Array.isArray(manifest.effects)) {
    errors.push('effects.json: missing effects array');
  } else {
    for (const effect of manifest.effects) {
      if (!effect || typeof effect !== 'object' || !effect.default) {
        errors.push('effects.json: malformed effect entry');
        continue;
      }
      await generateCase(engine, `${effect.id}/default`, effect.default, 'default', errors, stats);
      for (const preset of Array.isArray(effect.presets) ? effect.presets : []) {
        await generateCase(engine, `${effect.id}/${preset.name}`, preset, 'preset', errors, stats);
      }
    }
  }
  if (!gallery || !Array.isArray(gallery.items)) {
    errors.push('gallery.json: missing items array');
  } else {
    for (const item of gallery.items) {
      await generateCase(engine, `gallery/${item.id}`, item, 'gallery', errors, stats);
    }
  }

  if (errors.length > 0) {
    console.error(`bannerize failed with ${errors.length} error(s):`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }

  const effectsOut = `${JSON.stringify(manifest, null, 2)}\n`;
  const galleryOut = `${JSON.stringify(gallery, null, 2)}\n`;
  const changedFiles = [];
  if (effectsOut !== effectsRaw) changedFiles.push('web/site/data/effects.json');
  if (galleryOut !== galleryRaw) changedFiles.push('web/site/data/gallery.json');

  const styleSummary = ACTUAL_STYLES.map((s) => `${s}=${stats.styles[s] || 0}`).join(' ');
  const summary = `defaults=${stats.kind.default} presets=${stats.kind.preset} gallery=${stats.kind.gallery} ` +
    `styles=[${styleSummary}] max=${stats.maxWidth}x${stats.maxHeight}`;

  if (check) {
    if (changedFiles.length > 0) {
      console.error(`bannerize --check: stale data: ${changedFiles.join(', ')} (${summary})`);
      process.exit(1);
    }
    console.log(`bannerize --check: up to date (${summary})`);
    return;
  }

  for (const rel of changedFiles) {
    const abs = path.join(ROOT, rel);
    fs.writeFileSync(abs, rel.endsWith('effects.json') ? effectsOut : galleryOut, 'utf8');
  }
  if (changedFiles.length > 0) {
    console.log(`bannerize: wrote ${changedFiles.join(', ')} (${summary})`);
  } else {
    console.log(`bannerize: unchanged (${summary})`);
  }
}

main().catch((err) => {
  console.error(`bannerize error: ${(err && err.stack) || err}`);
  process.exit(1);
});
