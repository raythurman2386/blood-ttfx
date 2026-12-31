// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Playground: manifest-driven form, live wasm preview, URL-fragment recipe sync,
// CLI/embed/download share actions. All user data is rendered as text nodes only.

import {
  normalizeRecipe, decodeRecipe, encodeRecipe, recipeToRequest, cliCommand,
  embedSnippet, tokenizeShell, ANCHORS, ART_STYLES, LIMITS,
} from './recipe.js';
import { finalPlainText } from './sgr.js';
import { Player, bindPlayerShortcuts, observeVisibility } from './player.js';
import { loadEngine } from './engine.js';
import {
  $, cleanLabel, loadJson, watchReducedMotion, copyText, downloadBlob, downloadText,
  basenameForFile, randomU64String,
} from './ui.js';

const refs = {};
const state = {
  effects: [],
  byId: new Map(),
  fx: null,
  baseOptions: [],
  activePresetKey: null,
  activeLook: null,
  gallery: null,
  looks: [],
  applying: false,
  wantPlaying: true,
  player: null,
  engine: null,
  lastFrames: [],
  lastMeta: null,
  currentRecipe: null,
  revision: 0,
  renderBusy: false,
  renderQueued: null,
  renderSeq: 0,
  renderTimer: 0,
  shareSeq: 0,
  embedSeq: 0,
  visible: true,
  hashApplySeq: 0,
  reduced: { matches: () => false },
  art: null,
  artText: null,
  artSeq: 0,
  artRefitTimer: 0,
};

function cacheRefs() {
  const ids = [
    'global-alert', 'preview-prompt', 'preview-meta', 'screen', 'term', 'play-btn', 'restart-btn',
    'loop-chk', 'speed-sel', 'frame-read', 'frame-range', 'preview-status', 'render-error',
    'semantic-final', 'effect-sel', 'effect-blurb', 'effect-docs-link', 'presets', 'preset-hint',
    'text-input', 'text-count', 'title-input', 'seed-input', 'seed-random', 'cols-input',
    'rows-input', 'fps-input', 'maxframes-input', 'anchor-canvas', 'anchor-text', 'wrap-chk',
    'nocolor-chk', 'xterm-chk', 'extra-flags', 'recipe-size', 'copy-link', 'copy-cli',
    'copy-embed', 'dl-ttfx', 'dl-html', 'dl-json', 'copy-status', 'cli-out', 'embed-out',
    'term-frame', 'preview-expand', 'preview-origin', 'preview-effect', 'preview-blurb',
    'preview-cli', 'preview-copy-cli', 'preview-copy-status', 'looks', 'surprise-btn',
    'art-style', 'art-apply', 'art-auto', 'art-status',
  ];
  for (const id of ids) refs[id] = document.getElementById(id);
}

function setPromptText(effect, seed) {
  const bar = refs['preview-prompt'];
  if (!bar) return;
  bar.textContent = '';
  const b = document.createElement('b');
  b.textContent = '$';
  bar.appendChild(b);
  bar.appendChild(document.createTextNode(` ttfx ${cleanLabel(effect, 40)} --seed ${cleanLabel(String(seed), 24)}`));
}

function updatePreviewLabels(recipe) {
  if (refs['preview-meta']) refs['preview-meta'].textContent = `${recipe.cols} × ${recipe.rows} · ${recipe.fps} fps`;
  setPromptText(recipe.effect, recipe.seed);
}

// Playground-generated recipes are center-staged by default so short texts and
// compact animations sit in the middle of the canvas instead of bottom-left.
// Source recipes (presets/gallery items) that carry their own anchors keep them.
function recipeFromEffectDefault(fx, overrides = {}) {
  const d = fx.default || {};
  return normalizeRecipe({
    v: 1,
    effect: fx.id,
    title: '',
    text: d.text || '',
    seed: String(d.seed ?? 42),
    fps: d.fps ?? 60,
    cols: d.cols ?? 80,
    rows: d.rows ?? 24,
    max_frames: d.max_frames ?? 3000,
    anchor_canvas: d.anchor_canvas ?? 'c',
    anchor_text: d.anchor_text ?? 'c',
    options: Array.isArray(d.options) ? d.options.slice() : [],
    art: d.art,
    ...overrides,
  });
}

function recipeFromEffectPreset(fx, preset, overrides = {}) {
  const d = fx.default || {};
  return normalizeRecipe({
    v: 1,
    effect: fx.id,
    title: '',
    text: preset.text || '',
    seed: String(preset.seed ?? d.seed ?? 42),
    fps: preset.fps ?? d.fps ?? 60,
    cols: preset.cols ?? d.cols ?? 80,
    rows: preset.rows ?? d.rows ?? 24,
    max_frames: preset.max_frames ?? d.max_frames ?? 3000,
    anchor_canvas: preset.anchor_canvas ?? 'c',
    anchor_text: preset.anchor_text ?? 'c',
    options: Array.isArray(preset.options) ? preset.options.slice() : [],
    art: preset.art,
    ...overrides,
  });
}

function recipeFromGalleryItem(item, overrides = {}) {
  return normalizeRecipe({
    v: 1,
    effect: item.effect,
    title: item.title || '',
    text: item.text || '',
    seed: String(item.seed ?? 42),
    fps: item.fps ?? 60,
    cols: item.cols ?? 80,
    rows: item.rows ?? 24,
    max_frames: item.max_frames ?? 3000,
    anchor_canvas: item.anchor_canvas ?? 'c',
    anchor_text: item.anchor_text ?? 'c',
    options: Array.isArray(item.options) ? item.options.slice() : [],
    art: item.art,
    ...overrides,
  });
}

function updateTextCount() {
  const text = refs['text-input'].value || '';
  const bytes = new TextEncoder().encode(text).length;
  const lines = text.length === 0 ? 0 : text.split('\n').length;
  const chars = Array.from(text).length;
  const over = bytes > 8192;
  refs['text-count'].textContent = `${chars} chars · ${lines} lines · ${bytes} / 8192 bytes${over ? ' · over limit' : ''}`;
}

// ---------------------------------------------------------------------------
// ASCII-art banner toolbar: recipe metadata, manual bannerize, paste auto-art,
// canvas refit, and auto-growing textarea (no inner scrollbar for banner art).

const ART_STYLE_SET = new Set(ART_STYLES);
const PLAIN_ART_STATUS = 'plain text · bannerize to make ASCII art';

function setArtStatus(message, stateName = '') {
  const node = refs['art-status'];
  if (!node) return;
  node.textContent = message;
  if (stateName) node.dataset.state = stateName;
  else delete node.dataset.state;
}

function readArtStyle() {
  const raw = refs['art-style'] ? refs['art-style'].value : 'auto';
  return ART_STYLE_SET.has(raw) ? raw : 'auto';
}

function displayArtSource(source, max = 36) {
  const clean = cleanLabel(source == null ? '' : source, max + 1);
  const cps = Array.from(clean);
  return cps.length > max ? cps.slice(0, max).join('').trimEnd() + '…' : clean;
}

function artMetadataStatus(art) {
  const style = art && typeof art.style === 'string' ? art.style : 'auto';
  const src = displayArtSource(art ? art.source : '', 36);
  return `art: ${style} · from “${src}”`;
}

function plainArtStatus() {
  setArtStatus(PLAIN_ART_STATUS);
}

function artResultStatus(result, requestedStyle) {
  const text = typeof result.text === 'string' ? result.text : '';
  const lines = text ? text.split('\n').length : 0;
  const longest = text ? text.split('\n').reduce((m, line) => Math.max(m, Array.from(line).length), 0) : 0;
  const height = Number.isFinite(result.height) ? result.height : lines;
  const width = Number.isFinite(result.width) ? result.width : longest;
  const style = cleanLabel(result.style || requestedStyle || 'auto', 16) || 'auto';
  const parts = [`art: ${style}`, `${height} rows × ${width} cols`];
  if (Number(result.scaled) > 1) parts.push(`scaled ${result.scaled}× to fit`);
  if (result.wrapped) parts.push('wrapped');
  if (result.message) {
    const bits = cleanLabel(result.message, 100).split(/;\s*/).map((bit) => bit.trim()).filter(Boolean);
    for (const bit of bits) {
      const lower = bit.toLowerCase();
      if (/^wrapped\b/.test(lower)) continue;
      if (/^scaled\s+[0-9.]+x?\b/.test(lower)) continue;
      if (parts.some((p) => p.toLowerCase() === lower)) continue;
      parts.push(bit);
    }
  }
  return parts.join(' · ');
}

function clampBannerCaps() {
  const colsRaw = readIntInput(refs['cols-input']);
  const rowsRaw = readIntInput(refs['rows-input']);
  const cols = Number.isInteger(colsRaw) && colsRaw >= LIMITS.colsMin && colsRaw <= LIMITS.colsMax ? colsRaw : 80;
  const rows = Number.isInteger(rowsRaw) && rowsRaw >= LIMITS.rowsMin && rowsRaw <= LIMITS.rowsMax ? rowsRaw : 24;
  return {
    maxCols: Math.max(8, cols - 4),
    maxRows: Math.max(3, Math.min(rows - 8, 12)),
  };
}

function resizeTextarea() {
  const ta = refs['text-input'];
  if (!ta) return;
  const cs = getComputedStyle(ta);
  const fontSize = parseFloat(cs.fontSize) || 13;
  const lineHeight = parseFloat(cs.lineHeight) || fontSize * 1.5;
  const padV = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const borderV = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
  const artActive = state.artText !== null && ta.value === state.artText;
  // Generated art (up to 12 rows, max 236 cols) can wrap to ~108 visual lines
  // on a narrow mobile textarea; curated long art (Ravenwood) also wraps, so
  // give plain text a higher cap before falling back to native vertical scroll.
  const maxLines = artActive ? 120 : 64;
  const maxPx = Math.ceil(lineHeight * maxLines + padV + borderV);
  const minPx = Math.ceil(lineHeight * 4 + padV + borderV);
  ta.style.height = 'auto';
  const wanted = ta.scrollHeight + borderV;
  const height = Math.max(minPx, Math.min(wanted, maxPx));
  ta.style.height = `${height}px`;
  ta.style.overflowY = wanted > maxPx + 1 ? 'auto' : 'hidden';
}

function clearArtMetadata() {
  if (state.artRefitTimer) {
    clearTimeout(state.artRefitTimer);
    state.artRefitTimer = 0;
  }
  state.artSeq++;
  state.art = null;
  state.artText = null;
  plainArtStatus();
}

function scheduleArtRefit() {
  if (state.artRefitTimer) {
    clearTimeout(state.artRefitTimer);
    state.artRefitTimer = 0;
  }
  if (!state.art || state.artText === null || refs['text-input'].value !== state.artText) return;
  state.artSeq++;
  state.artRefitTimer = setTimeout(() => {
    state.artRefitTimer = 0;
    if (!state.art || state.artText === null || refs['text-input'].value !== state.artText) return;
    const { source, style } = state.art;
    void runBanner(source, style, { refit: true });
  }, 320);
}

async function runBanner(source, requestedStyle, opts = {}) {
  const seq = ++state.artSeq;
  const style = ART_STYLE_SET.has(requestedStyle) ? requestedStyle : 'auto';
  const sourceClean = String(source == null ? '' : source).replace(/\r\n?/g, '\n').trim();
  const { maxCols, maxRows } = clampBannerCaps();
  setArtStatus(opts.refit ? 'art: refitting to canvas…' : 'art: generating…', 'busy');
  let engine;
  try {
    engine = state.engine || await loadEngine();
    state.engine = engine;
  } catch (err) {
    if (seq !== state.artSeq) return { applied: false, status: 'stale' };
    const msg = err && err.message ? err.message : String(err);
    setArtStatus(`art unavailable: ${msg}`, 'error');
    return { applied: false, status: 'unavailable' };
  }
  if (seq !== state.artSeq) return { applied: false, status: 'stale' };
  if (!engine || typeof engine.banner !== 'function') {
    setArtStatus('art unavailable: engine.banner is not available in this build', 'error');
    return { applied: false, status: 'unavailable' };
  }
  let result;
  try {
    result = await engine.banner(sourceClean, { style, maxCols, maxRows });
  } catch (err) {
    if (seq !== state.artSeq) return { applied: false, status: 'stale' };
    const msg = err && err.message ? err.message : String(err);
    setArtStatus(`art failed: ${msg}`, 'error');
    return { applied: false, status: 'error' };
  }
  if (seq !== state.artSeq) return { applied: false, status: 'stale' };
  if (!result || typeof result !== 'object' || result.ok === false) {
    const msg = result && result.message ? cleanLabel(result.message, 120) : 'could not generate banner';
    setArtStatus(`art: ${msg}`, 'error');
    return { applied: false, status: 'error' };
  }
  if (result.fallback || result.style === 'plain') {
    const why = result.message ? cleanLabel(result.message, 100) : `could not render “${style}”`;
    setArtStatus(`art: plain fallback — ${why}; text unchanged`, 'error');
    return { applied: false, status: 'fallback' };
  }
  if (typeof result.text !== 'string' || result.text.length === 0) {
    setArtStatus('art: generator returned no art; text unchanged', 'error');
    return { applied: false, status: 'error' };
  }
  state.applying = true;
  try {
    refs['text-input'].value = result.text;
    state.art = { source: sourceClean, style };
    state.artText = result.text;
    updateTextCount();
    resizeTextarea();
  } finally {
    state.applying = false;
  }
  setArtStatus(artResultStatus(result, style));
  markChanged();
  return { applied: true, status: 'ok' };
}

async function applyBanner() {
  const btn = refs['art-apply'];
  if (btn && btn.disabled) return;
  if (btn) btn.disabled = true;
  const current = refs['text-input'].value;
  const style = readArtStyle();
  const source = state.art && state.artText !== null && current === state.artText ? state.art.source : current;
  try {
    await runBanner(source, style, { refit: false });
  } finally {
    if (btn) btn.disabled = false;
  }
}

function isBannerCandidate(text) {
  if (typeof text !== 'string') return false;
  if (/[\r\n]/.test(text)) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const cps = Array.from(trimmed);
  if (cps.length < 1 || cps.length > 40) return false;
  if (/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/.test(trimmed)) return false;
  if (/[\u2500-\u259f]/.test(trimmed)) return false; // already box/block art, not plain text
  return true;
}

function onTextPaste(ev) {
  const auto = refs['art-auto'];
  if (!auto || !auto.checked) return;
  const ta = refs['text-input'];
  if (!ta) return;
  const cd = ev.clipboardData;
  if (!cd || typeof cd.getData !== 'function') return;
  const pasted = cd.getData('text');
  if (!isBannerCandidate(pasted)) return;
  const current = ta.value || '';
  const selStart = Number.isInteger(ta.selectionStart) ? ta.selectionStart : current.length;
  const selEnd = Number.isInteger(ta.selectionEnd) ? ta.selectionEnd : selStart;
  const coversAll = current === '' || (selStart === 0 && selEnd === current.length);
  if (!coversAll) return; // partial paste stays native and the input handler clears art metadata
  if (state.engine && typeof state.engine.banner !== 'function') {
    setArtStatus('art unavailable: engine.banner is not available in this build', 'error');
    return;
  }
  ev.preventDefault();
  const btn = refs['art-apply'];
  if (btn) btn.disabled = true;
  void runBanner(pasted.trim(), readArtStyle(), { refit: false }).finally(() => {
    if (btn) btn.disabled = false;
  });
}

function bindArtControls() {
  if (refs['art-apply']) refs['art-apply'].addEventListener('click', () => { void applyBanner(); });
  if (refs['text-input']) refs['text-input'].addEventListener('paste', onTextPaste);
  window.addEventListener('resize', () => { resizeTextarea(); });
  resizeTextarea();
}

function syncEffectMeta() {
  const fx = state.fx;
  if (!fx) return;
  const blurb = cleanLabel(fx.blurb || '', 160);
  refs['effect-blurb'].textContent = blurb;
  refs['effect-docs-link'].href = `effect.html?id=${encodeURIComponent(fx.id)}`;
  refs['effect-docs-link'].textContent = `${fx.id} docs, flags & presets →`;
  if (refs['preview-effect']) refs['preview-effect'].textContent = fx.id;
  if (refs['preview-origin']) {
    const original = fx.origin === 'original';
    refs['preview-origin'].textContent = original ? 'original' : 'ttfx port';
    refs['preview-origin'].className = original ? 'pill pill-origin' : 'pill';
  }
  if (refs['preview-blurb']) refs['preview-blurb'].textContent = cleanLabel(fx.blurb || '', 140);
}

function optionFlagCount(options) {
  return (Array.isArray(options) ? options : []).filter((t) => /^--?[a-zA-Z]/.test(String(t))).length;
}

function buildChips() {
  const fx = state.fx;
  const wrap = refs.presets;
  wrap.textContent = '';
  if (!fx) return;
  const entries = [{ key: 'default', name: 'default', blurb: 'engine defaults', meta: 'baseline' }];
  for (const preset of Array.isArray(fx.presets) ? fx.presets : []) {
    const flags = optionFlagCount(preset.options);
    entries.push({
      key: `p:${preset.name}`,
      name: cleanLabel(preset.name, 48),
      blurb: cleanLabel(preset.blurb || 'preset', 120),
      meta: flags > 0 ? `${flags} ${flags === 1 ? 'flag' : 'flags'}` : 'no flags',
    });
  }
  for (const entry of entries) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-card';
    btn.dataset.key = entry.key;
    btn.title = `${entry.name} — ${entry.blurb}`;
    btn.setAttribute('aria-pressed', state.activePresetKey === entry.key ? 'true' : 'false');
    const name = document.createElement('span');
    name.className = 'preset-card-name';
    name.textContent = entry.name;
    const blurb = document.createElement('span');
    blurb.className = 'preset-card-blurb';
    blurb.textContent = entry.blurb;
    const meta = document.createElement('span');
    meta.className = 'preset-card-meta';
    meta.textContent = entry.meta;
    btn.append(name, blurb, meta);
    btn.addEventListener('click', () => applyPresetKey(entry.key));
    wrap.appendChild(btn);
  }
}

function updateChips() {
  const wrap = refs.presets;
  if (!wrap) return;
  for (const btn of Array.from(wrap.querySelectorAll('button.preset-card'))) {
    btn.setAttribute('aria-pressed', btn.dataset.key === state.activePresetKey ? 'true' : 'false');
  }
}

function snippetFromText(text) {
  const lines = String(text == null ? '' : text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((line) => {
      const cps = Array.from(line);
      return cps.length > 36 ? cps.slice(0, 35).join('') + '…' : line;
    });
  return lines.length ? lines.join('\n') : '…';
}

const QUICK_LOOK_IDS = ['colorshift-banner', 'matrix-rain', 'blooddrip-machine', 'fireworks-finale', 'thunderstorm-front'];

function buildLookCatalog(gallery) {
  const looks = [];
  const seen = new Set();
  const add = (item, id, title, blurb) => {
    if (!item || !state.byId.has(item.effect) || seen.has(id)) return;
    seen.add(id);
    looks.push({
      id,
      item,
      title: cleanLabel(title || item.title || item.effect, 48),
      effect: item.effect,
      blurb: cleanLabel(blurb || item.blurb || '', 100),
      snippet: snippetFromText(item.text),
    });
  };
  if (gallery && gallery.featured && gallery.featured.effect) {
    const f = gallery.featured;
    add(f, f.id || 'featured', f.title || 'Ravenwood', f.subtitle || f.blurb || '');
  }
  const byId = new Map();
  const all = Array.isArray(gallery && gallery.items) ? gallery.items : [];
  for (const it of all) if (it && it.id) byId.set(it.id, it);
  for (const id of QUICK_LOOK_IDS) {
    const it = byId.get(id);
    if (it) {
      add(it, it.id, it.title, it.blurb);
      byId.delete(id);
    }
    if (looks.length >= 6) break;
  }
  if (looks.length < 6) {
    for (const it of byId.values()) {
      if (looks.length >= 6) break;
      add(it, it.id, it.title, it.blurb);
    }
  }
  return looks;
}

function buildLooks() {
  const wrap = refs.looks;
  if (!wrap) return;
  wrap.textContent = '';
  for (const look of state.looks) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'look-card';
    btn.dataset.look = look.id;
    btn.setAttribute('aria-pressed', state.activeLook === look.id ? 'true' : 'false');
    btn.setAttribute('aria-label', `${look.title} — ${look.effect} quick look: ${look.blurb}`);
    const top = document.createElement('span');
    top.className = 'look-top';
    const title = document.createElement('span');
    title.className = 'look-title';
    title.textContent = look.title;
    const pill = document.createElement('span');
    pill.className = 'pill look-fx';
    pill.textContent = look.effect;
    top.append(title, pill);
    const blurb = document.createElement('span');
    blurb.className = 'look-blurb';
    blurb.textContent = look.blurb;
    const snippet = document.createElement('span');
    snippet.className = 'look-snippet';
    snippet.setAttribute('aria-hidden', 'true');
    snippet.textContent = look.snippet;
    btn.append(top, blurb, snippet);
    btn.addEventListener('click', () => applyLook(look.id));
    wrap.appendChild(btn);
  }
}

function updateLooks() {
  const wrap = refs.looks;
  if (!wrap) return;
  for (const btn of Array.from(wrap.querySelectorAll('button.look-card'))) {
    btn.setAttribute('aria-pressed', btn.dataset.look === state.activeLook ? 'true' : 'false');
  }
}

function applyLook(id) {
  const look = state.looks.find((l) => l.id === id);
  if (!look) return;
  const recipe = recipeFromGalleryItem(look.item);
  fillForm(recipe, null);
  state.activeLook = id;
  updateLooks();
  refs['preset-hint'].textContent = `loaded look “${cleanLabel(look.title, 48)}” — edit anything; the link follows.`;
  markChanged(true);
}

function surprisePick() {
  if (!state.effects.length) return;
  const seed = randomU64String();
  const galleryMode = state.looks.length > 0 && Math.random() < 0.58;
  let recipe = null;
  let presetKey = null;
  let lookId = null;
  let hint = '';
  if (galleryMode) {
    const look = state.looks[Math.floor(Math.random() * state.looks.length)];
    recipe = recipeFromGalleryItem(look.item, { seed });
    lookId = look.id;
    hint = `surprise — loaded look “${cleanLabel(look.title, 48)}” with a fresh seed.`;
  } else {
    const fx = state.effects[Math.floor(Math.random() * state.effects.length)];
    const presets = Array.isArray(fx.presets) ? fx.presets.filter((p) => p && p.name) : [];
    if (presets.length && Math.random() < 0.85) {
      const preset = presets[Math.floor(Math.random() * presets.length)];
      presetKey = `p:${preset.name}`;
      recipe = recipeFromEffectPreset(fx, preset, { seed });
      hint = `surprise — loaded ${fx.id} · ${cleanLabel(preset.name, 40)} with a fresh seed.`;
    } else {
      presetKey = 'default';
      recipe = recipeFromEffectDefault(fx, { seed });
      hint = `surprise — loaded ${fx.id} · default with a fresh seed.`;
    }
  }
  fillForm(recipe, presetKey);
  state.activeLook = lookId;
  updateLooks();
  refs['preset-hint'].textContent = `${hint} edit anything; the link follows.`;
  markChanged(true);
}

function splitFlags(recipe) {
  let base = recipe.options.slice();
  let extra = '';
  if (recipe.flags) {
    try {
      const toks = tokenizeShell(recipe.flags);
      if (toks.length > 0 && toks.length <= base.length &&
          toks.every((t, i) => base[base.length - toks.length + i] === t)) {
        base = base.slice(0, -toks.length);
        extra = recipe.flags;
      }
    } catch {
      extra = '';
    }
  }
  return { base, extra };
}

function fillForm(recipe, presetKey = null) {
  state.applying = true;
  try {
    const fx = state.byId.get(recipe.effect);
    if (!fx) throw new Error(`unknown effect "${recipe.effect}"`);
    state.wantPlaying = true;
    if (refs['copy-status'] && refs['copy-status'].textContent) refs['copy-status'].textContent = '';
    if (refs['preview-copy-status'] && refs['preview-copy-status'].textContent) refs['preview-copy-status'].textContent = '';
    if (state.artRefitTimer) {
      clearTimeout(state.artRefitTimer);
      state.artRefitTimer = 0;
    }
    state.artSeq++;
    state.fx = fx;
    refs['effect-sel'].value = fx.id;
    syncEffectMeta();
    refs['text-input'].value = recipe.text;
    state.art = recipe.art ? { source: recipe.art.source, style: recipe.art.style } : null;
    state.artText = recipe.art ? recipe.text : null;
    if (refs['art-style']) refs['art-style'].value = recipe.art ? recipe.art.style : 'auto';
    if (recipe.art) setArtStatus(artMetadataStatus(recipe.art));
    else plainArtStatus();
    refs['title-input'].value = recipe.title || '';
    refs['seed-input'].value = recipe.seed;
    refs['cols-input'].value = String(recipe.cols);
    refs['rows-input'].value = String(recipe.rows);
    refs['fps-input'].value = String(recipe.fps);
    refs['maxframes-input'].value = String(recipe.max_frames);
    refs['anchor-canvas'].value = recipe.anchor_canvas;
    refs['anchor-text'].value = recipe.anchor_text;
    refs['wrap-chk'].checked = !!recipe.wrap_text;
    refs['nocolor-chk'].checked = !!recipe.no_color;
    refs['xterm-chk'].checked = !!recipe.xterm_colors;
    const split = splitFlags(recipe);
    state.baseOptions = split.base;
    refs['extra-flags'].value = split.extra;
    state.activePresetKey = presetKey;
    updateTextCount();
    resizeTextarea();
    buildChips();
    updatePreviewLabels(recipe);
  } finally {
    state.applying = false;
  }
}

function applyPresetKey(key) {
  const fx = state.fx;
  if (!fx) return;
  let recipe;
  if (key === 'default') {
    recipe = recipeFromEffectDefault(fx);
  } else {
    const name = key.slice(2);
    const preset = (fx.presets || []).find((p) => p.name === name);
    if (!preset) return;
    recipe = recipeFromEffectPreset(fx, preset);
  }
  state.activeLook = null;
  updateLooks();
  fillForm(recipe, key);
  refs['preset-hint'].textContent = `loaded ${key === 'default' ? 'default run' : `preset “${cleanLabel(key.slice(2), 48)}”`} — edit anything; the link follows.`;
  markChanged(true);
}

function readIntInput(node) {
  const raw = String(node.value || '').trim();
  return /^[0-9]+$/.test(raw) ? Number(raw) : NaN;
}

function fieldFromMessage(msg) {
  const s = String(msg || '');
  if (s.startsWith('text ') || s.startsWith('text is')) return 'text';
  if (s.startsWith('title ')) return 'title';
  if (s.startsWith('seed')) return 'seed';
  if (s.startsWith('cols ')) return 'cols';
  if (s.startsWith('rows ')) return 'rows';
  if (s.startsWith('fps ')) return 'fps';
  if (s.startsWith('max_frames ')) return 'max_frames';
  if (s.startsWith('options')) return 'extra';
  if (s.startsWith('flags')) return 'extra';
  if (s.startsWith('anchor_canvas')) return 'anchor_canvas';
  if (s.startsWith('anchor_text')) return 'anchor_text';
  if (s.startsWith('art')) return 'text';
  if (s.startsWith('effect')) return 'effect';
  return '';
}

const FIELD_NODES = {
  text: 'text-input',
  title: 'title-input',
  seed: 'seed-input',
  cols: 'cols-input',
  rows: 'rows-input',
  fps: 'fps-input',
  max_frames: 'maxframes-input',
  extra: 'extra-flags',
  effect: 'effect-sel',
  anchor_canvas: 'anchor-canvas',
  anchor_text: 'anchor-text',
};

function setInvalid(field) {
  for (const id of Object.values(FIELD_NODES)) {
    const node = refs[id];
    if (node) node.removeAttribute('aria-invalid');
  }
  const targetId = FIELD_NODES[field];
  if (targetId && refs[targetId]) refs[targetId].setAttribute('aria-invalid', 'true');
}

function clearInvalid() {
  for (const id of Object.values(FIELD_NODES)) {
    const node = refs[id];
    if (node) node.removeAttribute('aria-invalid');
  }
}

function buildRecipe() {
  const fx = state.fx;
  if (!fx) return { ok: false, error: 'effect manifest is not loaded', field: 'effect' };
  let extraTokens = [];
  const extraRaw = refs['extra-flags'].value;
  try {
    extraTokens = tokenizeShell(extraRaw);
  } catch (err) {
    return { ok: false, error: `extra flags: ${err && err.message ? err.message : String(err)}`, field: 'extra' };
  }
  const raw = {
    v: 1,
    effect: fx.id,
    title: refs['title-input'].value,
    text: refs['text-input'].value,
    seed: String(refs['seed-input'].value || '').trim(),
    fps: readIntInput(refs['fps-input']),
    cols: readIntInput(refs['cols-input']),
    rows: readIntInput(refs['rows-input']),
    max_frames: readIntInput(refs['maxframes-input']),
    no_color: refs['nocolor-chk'].checked,
    wrap_text: refs['wrap-chk'].checked,
    xterm_colors: refs['xterm-chk'].checked,
    anchor_canvas: refs['anchor-canvas'].value,
    anchor_text: refs['anchor-text'].value,
    options: state.baseOptions.concat(extraTokens),
  };
  const flags = extraRaw.trim();
  if (flags) raw.flags = flags;
  if (state.art && refs['text-input'].value === state.artText) {
    raw.art = { source: state.art.source, style: state.art.style };
  }
  try {
    return { ok: true, recipe: normalizeRecipe(raw) };
  } catch (err) {
    const message = err && err.message ? err.message : String(err);
    return { ok: false, error: message, field: fieldFromMessage(message) };
  }
}

function showFormError(built) {
  const box = refs['render-error'];
  if (!box) return;
  box.hidden = false;
  box.textContent = built.field === 'extra' && !built.error.startsWith('extra flags:')
    ? `extra flags: ${built.error}`
    : built.error;
  setInvalid(built.field);
}

function clearFormError() {
  const box = refs['render-error'];
  if (box) {
    box.hidden = true;
    box.textContent = '';
  }
  clearInvalid();
}

function setStatus(text) {
  if (refs['preview-status']) refs['preview-status'].textContent = text;
}

function updateCli(recipe) {
  const cmd = cliCommand(recipe);
  if (refs['cli-out']) refs['cli-out'].textContent = cmd;
  if (refs['preview-cli']) refs['preview-cli'].textContent = cmd;
}

function setPreviewState(stateName) {
  const frame = refs['term-frame'];
  if (frame) frame.dataset.state = stateName || 'empty';
}

function updateExpandUi() {
  const frame = refs['term-frame'];
  const btn = refs['preview-expand'];
  if (!btn) return;
  const supported = !!(frame && typeof frame.requestFullscreen === 'function' && document.fullscreenEnabled !== false);
  if (!supported) {
    btn.disabled = true;
    btn.setAttribute('aria-pressed', 'false');
    btn.title = 'fullscreen is not available in this browser';
    return;
  }
  const active = document.fullscreenElement === frame;
  btn.disabled = false;
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  btn.textContent = active ? 'exit fullscreen' : 'expand';
  btn.title = active ? 'exit fullscreen preview (f)' : 'toggle fullscreen preview (f)';
}

async function togglePreviewFullscreen() {
  const frame = refs['term-frame'];
  if (!frame || typeof frame.requestFullscreen !== 'function') return;
  try {
    if (document.fullscreenElement === frame) {
      await document.exitFullscreen();
    } else if (document.fullscreenElement) {
      await document.exitFullscreen();
      await frame.requestFullscreen();
    } else {
      await frame.requestFullscreen();
    }
  } catch {
    // Fullscreen can be blocked by browser or embed policy; keep the inline stage.
  }
}

function bindFullscreen() {
  updateExpandUi();
  if (refs['preview-expand']) {
    refs['preview-expand'].addEventListener('click', () => { togglePreviewFullscreen(); });
  }
  document.addEventListener('fullscreenchange', updateExpandUi);
}

function scheduleSourceSnippet(recipe) {
  const seq = ++state.embedSeq;
  if (refs['embed-out']) refs['embed-out'].textContent = 'building embed snippet…';
  embedSnippet(recipe, { baseUrl: location.href.split('#')[0] }).then((snippet) => {
    if (seq !== state.embedSeq) return;
    if (refs['embed-out']) refs['embed-out'].textContent = snippet;
  }).catch((err) => {
    if (seq !== state.embedSeq) return;
    if (refs['embed-out']) refs['embed-out'].textContent = 'embed unavailable: ' + (err && err.message ? err.message : String(err));
  });
}

async function updateShare(recipe) {
  const seq = ++state.shareSeq;
  let frag;
  try {
    frag = await encodeRecipe(recipe);
  } catch (err) {
    if (seq !== state.shareSeq) return;
    if (refs['recipe-size']) refs['recipe-size'].textContent = 'recipe link unavailable: ' + (err && err.message ? err.message : String(err));
    return;
  }
  if (seq !== state.shareSeq) return;
  const base = location.href.split('#')[0];
  const url = base + frag;
  const next = location.pathname + location.search + frag;
  if (location.hash !== frag) {
    try { history.replaceState(null, '', next); } catch { /* ignore */ }
  }
  const warn = frag.length > 2000 ? ' · long link (over 2,000 chars)' : '';
  if (refs['recipe-size']) {
    refs['recipe-size'].textContent = `recipe link: ${frag.length} chars (${frag.slice(3, 5)} codec)${warn}`;
  }
  void url;
  scheduleSourceSnippet(recipe);
}

function queueRender(recipe) {
  state.renderQueued = recipe;
  const seq = ++state.renderSeq;
  if (state.renderBusy) return;
  pumpRender(seq);
}

async function pumpRender(seq) {
  const recipe = state.renderQueued;
  if (!recipe) return;
  state.renderQueued = null;
  state.renderBusy = true;
  const mySeq = seq;
  try {
    if (!state.player || state.player.total === 0) {
      showSourcePoster(recipe);
    }
    setStatus('loading wasm engine…');
    state.engine = state.engine || await loadEngine();
    setStatus('rendering frames with the wasm engine…');
    const t0 = performance.now();
    const result = await state.engine.renderAll(recipeToRequest(recipe));
    const ms = Math.round(performance.now() - t0);
    if (mySeq !== state.renderSeq) return;
    applyRenderResult(recipe, result, ms);
  } catch (err) {
    if (mySeq !== state.renderSeq) return;
    applyRenderError(recipe, err);
  } finally {
    state.renderBusy = false;
    if (state.renderQueued) {
      const nextSeq = state.renderSeq;
      pumpRender(nextSeq);
    }
  }
}

function showSourcePoster(recipe) {
  const term = refs.term;
  if (!term) return;
  setPreviewState('loading');
  term.classList.add('term-poster');
  term.textContent = recipe.text;
  term.style.setProperty('--cols', String(recipe.cols));
  term.style.setProperty('--rows', String(recipe.rows));
  if (refs['semantic-final']) refs['semantic-final'].textContent = recipe.text;
  if (refs['frame-read']) refs['frame-read'].textContent = 'frame 0 / 0';
}

function setTransportEnabled(enabled) {
  if (refs['play-btn']) refs['play-btn'].disabled = !enabled;
  if (refs['restart-btn']) refs['restart-btn'].disabled = !enabled;
  if (refs['frame-range']) refs['frame-range'].disabled = !enabled;
}

function applyRenderResult(recipe, result, ms) {
  const frames = result && Array.isArray(result.frames) ? result.frames : [];
  if (!frames.length) {
    applyRenderError(recipe, new Error('engine returned no frames'));
    return;
  }
  clearFormError();
  state.lastFrames = frames;
  state.lastMeta = { ms, count: frames.length };
  const term = refs.term;
  term.classList.remove('term-poster');
  term.style.setProperty('--cols', String(recipe.cols));
  term.style.setProperty('--rows', String(recipe.rows));
  if (refs['semantic-final']) refs['semantic-final'].textContent = finalPlainText(frames);
  const range = refs['frame-range'];
  range.max = String(frames.length - 1);
  range.value = '0';
  range.disabled = false;
  setTransportEnabled(true);
  const motionOk = !state.reduced.matches();
  const autoplay = motionOk && state.wantPlaying;
  state.player.setFrames(frames, {
    fps: recipe.fps,
    startAt: motionOk ? 'first' : 'last',
    autoplay,
    loop: refs['loop-chk'].checked,
  });
  if (!motionOk) {
    setStatus(frames.length === 1
      ? `1 frame · still (rendered in ${ms} ms)`
      : `final frame of ${frames.length} — press play to animate (rendered in ${ms} ms)`);
  } else if (!autoplay) {
    setStatus(`rendered ${frames.length} frame${frames.length === 1 ? '' : 's'} in ${ms} ms — paused`);
  }
}

function applyRenderError(recipe, err) {
  const msg = err && err.message ? err.message : String(err);
  state.lastFrames = [];
  state.lastMeta = null;
  if (state.player) state.player.clear();
  setTransportEnabled(false);
  showSourcePoster(recipe);
  const box = refs['render-error'];
  if (box) {
    box.hidden = false;
    box.textContent = 'render failed: ' + msg;
  }
  setPreviewState('error');
  setStatus('render failed — see the error above');
}

function refresh(immediate = false) {
  if (state.renderTimer) {
    clearTimeout(state.renderTimer);
    state.renderTimer = 0;
  }
  const run = () => {
    const built = buildRecipe();
    if (!built.ok) {
      showFormError(built);
      state.currentRecipe = null;
      if (refs['recipe-size']) refs['recipe-size'].textContent = 'recipe link: — (fix the error above)';
      setStatus('fix the highlighted field');
      return;
    }
    state.currentRecipe = built.recipe;
    clearFormError();
    if (refs['copy-status'] && refs['copy-status'].textContent.startsWith('cannot continue:')) {
      refs['copy-status'].textContent = '';
    }
    updatePreviewLabels(built.recipe);
    updateCli(built.recipe);
    updateShare(built.recipe);
    queueRender(built.recipe);
  };
  if (immediate) run();
  else state.renderTimer = setTimeout(() => { state.renderTimer = 0; run(); }, 200);
}

function markChanged(immediate = false) {
  state.revision++;
  refresh(immediate);
}

function showGlobalAlert(message) {
  const box = refs['global-alert'];
  if (!box) return;
  if (!message) {
    box.hidden = true;
    box.textContent = '';
    return;
  }
  box.hidden = false;
  box.textContent = message;
}

function onFormEdited(ev) {
  if (state.applying) return;
  const target = ev && ev.target ? ev.target : null;
  if (target === refs['text-input']) {
    clearArtMetadata();
    resizeTextarea();
  } else if (target === refs['cols-input'] || target === refs['rows-input']) {
    scheduleArtRefit();
  }
  const alertBox = refs['global-alert'];
  if (alertBox && !alertBox.hidden && alertBox.textContent.indexOf('invalid recipe link') === 0) {
    showGlobalAlert('');
  }
  updateTextCount();
  if (refs['preview-copy-status'] && refs['preview-copy-status'].textContent) {
    refs['preview-copy-status'].textContent = '';
  }
  if (refs['copy-status'] && refs['copy-status'].textContent) {
    refs['copy-status'].textContent = '';
  }
  const hadActivePreset = state.activePresetKey !== null;
  const hadActiveLook = state.activeLook !== null;
  if (hadActivePreset) {
    state.activePresetKey = null;
    updateChips();
  }
  if (hadActiveLook) {
    state.activeLook = null;
    updateLooks();
  }
  if (hadActivePreset || hadActiveLook) {
    refs['preset-hint'].textContent = 'edited — the shared link carries your changes.';
  }
  markChanged();
}

function bindForm() {
  const textInputs = [
    refs['text-input'], refs['title-input'], refs['seed-input'], refs['cols-input'],
    refs['rows-input'], refs['fps-input'], refs['maxframes-input'], refs['extra-flags'],
  ];
  for (const node of textInputs) node.addEventListener('input', onFormEdited);
  for (const node of [refs['anchor-canvas'], refs['anchor-text'], refs['wrap-chk'], refs['nocolor-chk'], refs['xterm-chk']]) {
    node.addEventListener('change', onFormEdited);
  }
  refs['effect-sel'].addEventListener('change', () => {
    const fx = state.byId.get(refs['effect-sel'].value);
    if (!fx) return;
    state.fx = fx;
    syncEffectMeta();
    refs['preset-hint'].textContent = 'pick a preset to load its text, seed and options.';
    applyPresetKey('default');
  });
  refs['seed-random'].addEventListener('click', () => {
    refs['seed-input'].value = randomU64String();
    state.activePresetKey = null;
    updateChips();
    state.activeLook = null;
    updateLooks();
    refs['preset-hint'].textContent = 'random u64 seed — pinned in the shared link.';
    markChanged();
  });
  if (refs['surprise-btn']) refs['surprise-btn'].addEventListener('click', surprisePick);
  refs['preview-status'].textContent = refs['preview-status'].textContent || '';
}

function bindPlayerControls() {
  refs['play-btn'].addEventListener('click', () => {
    if (!state.player || state.player.total <= 1) return;
    if (state.player.playing) {
      state.wantPlaying = false;
      state.player.pause();
    } else {
      state.wantPlaying = true;
      state.player.play();
    }
  });
  refs['restart-btn'].addEventListener('click', () => {
    if (!state.player || state.player.total <= 1) return;
    state.wantPlaying = true;
    state.player.restart();
  });
  refs['loop-chk'].addEventListener('change', () => {
    if (state.player) state.player.setLoop(refs['loop-chk'].checked);
  });
  refs['speed-sel'].addEventListener('change', () => {
    const s = parseFloat(refs['speed-sel'].value);
    if (state.player) state.player.setSpeed(Number.isFinite(s) && s > 0 ? s : 1);
  });
  refs['frame-range'].addEventListener('input', () => {
    if (!state.player || state.player.total === 0) return;
    state.player.seek(Number(refs['frame-range'].value));
  });
}

function onPlayerState(stateName) {
  const player = state.player;
  const total = player ? player.total : 0;
  const playing = stateName === 'playing';
  const single = total === 1;
  setPreviewState(stateName);
  const playBtn = refs['play-btn'];
  playBtn.disabled = total === 0 || single;
  refs['restart-btn'].disabled = total <= 1;
  if (refs['frame-range']) refs['frame-range'].disabled = total <= 1;
  playBtn.textContent = playing ? 'pause' : (single ? 'still' : 'play');
  playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
  const meta = state.lastMeta;
  if (stateName === 'playing') {
    setStatus(`playing · ${total} frames${meta ? ` · rendered in ${meta.ms} ms` : ''}`);
  } else if (stateName === 'done') {
    setStatus(`played to the end · ${total} frames — press play to replay`);
  } else if (stateName === 'paused') {
    setStatus(`paused at frame ${player.index + 1} / ${total}`);
  } else if (stateName === 'still') {
    setStatus(`1 frame · still${meta ? ` · rendered in ${meta.ms} ms` : ''}`);
  } else {
    setStatus('no frames');
  }
}

function onPlayerFrame(index, total) {
  const shown = total > 0 ? index + 1 : 0;
  if (refs['frame-read']) refs['frame-read'].textContent = `frame ${shown} / ${total}`;
  const range = refs['frame-range'];
  if (range && document.activeElement !== range) range.value = String(index);
  if (range) range.setAttribute('aria-valuetext', `frame ${shown} of ${total}`);
}

async function currentRecipeOrError() {
  const built = buildRecipe();
  if (!built.ok) {
    showFormError(built);
    if (refs['copy-status']) refs['copy-status'].textContent = 'cannot continue: ' + built.error;
    return null;
  }
  state.currentRecipe = built.recipe;
  return built.recipe;
}

function bindShareActions() {
  refs['copy-link'].addEventListener('click', async () => {
    const recipe = await currentRecipeOrError();
    if (!recipe) return;
    try {
      const frag = await encodeRecipe(recipe);
      const url = location.href.split('#')[0] + frag;
      await copyText(url, refs['copy-status'], 'permalink copied to clipboard');
    } catch (err) {
      refs['copy-status'].textContent = 'could not copy permalink: ' + (err && err.message ? err.message : String(err));
    }
  });

  refs['copy-cli'].addEventListener('click', async () => {
    const recipe = await currentRecipeOrError();
    if (!recipe) return;
    await copyText(cliCommand(recipe), refs['copy-status'], 'CLI command copied to clipboard');
  });

  if (refs['preview-copy-cli']) {
    refs['preview-copy-cli'].addEventListener('click', async () => {
      const recipe = await currentRecipeOrError();
      if (!recipe) return;
      await copyText(cliCommand(recipe), refs['copy-status'], 'CLI command copied to clipboard');
      if (refs['preview-copy-status']) refs['preview-copy-status'].textContent = refs['copy-status'].textContent;
    });
  }

  refs['copy-embed'].addEventListener('click', async () => {
    const recipe = await currentRecipeOrError();
    if (!recipe) return;
    try {
      const snippet = await embedSnippet(recipe, { baseUrl: location.href.split('#')[0] });
      await copyText(snippet, refs['copy-status'], 'embed iframe snippet copied to clipboard');
    } catch (err) {
      refs['copy-status'].textContent = 'could not build embed snippet: ' + (err && err.message ? err.message : String(err));
    }
  });

  refs['dl-json'].addEventListener('click', async () => {
    const recipe = await currentRecipeOrError();
    if (!recipe) return;
    const name = `${basenameForFile(recipe)}.recipe.json`;
    downloadText(JSON.stringify(recipe, null, 2) + '\n', name, 'application/json;charset=utf-8');
    refs['copy-status'].textContent = `downloaded ${name}`;
  });

  refs['dl-ttfx'].addEventListener('click', async () => {
    const recipe = await currentRecipeOrError();
    if (!recipe) return;
    const btn = refs['dl-ttfx'];
    btn.disabled = true;
    refs['copy-status'].textContent = 'rendering .ttfx cartridge…';
    try {
      const engine = state.engine || await loadEngine();
      state.engine = engine;
      const bytes = await engine.exportTtfx(recipeToRequest(recipe), recipe.title || recipe.effect);
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const name = `${basenameForFile(recipe)}.ttfx`;
      downloadBlob(new Blob([data], { type: 'application/octet-stream' }), name);
      refs['copy-status'].textContent = `downloaded ${name} (${data.length} bytes)`;
    } catch (err) {
      refs['copy-status'].textContent = 'could not export .ttfx: ' + (err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });

  refs['dl-html'].addEventListener('click', async () => {
    const recipe = await currentRecipeOrError();
    if (!recipe) return;
    const btn = refs['dl-html'];
    btn.disabled = true;
    refs['copy-status'].textContent = 'rendering standalone .html player…';
    try {
      const engine = state.engine || await loadEngine();
      state.engine = engine;
      const html = await engine.exportHtml(recipeToRequest(recipe), recipe.title || recipe.effect);
      const name = `${basenameForFile(recipe)}.html`;
      downloadText(String(html), name, 'text/html;charset=utf-8');
      refs['copy-status'].textContent = `downloaded ${name} (${String(html).length} chars)`;
    } catch (err) {
      refs['copy-status'].textContent = 'could not export .html: ' + (err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
}

function populateStaticSelects() {
  for (const id of ['anchor-canvas', 'anchor-text']) {
    const sel = refs[id];
    sel.textContent = '';
    for (const a of ANCHORS) {
      const opt = document.createElement('option');
      opt.value = a;
      opt.textContent = a;
      sel.appendChild(opt);
    }
    sel.value = 'sw';
  }
}

function populateEffectSelect() {
  const sel = refs['effect-sel'];
  sel.textContent = '';
  const groups = [
    { label: 'ttfx · parity ports', items: state.effects.filter((fx) => fx.origin !== 'original') },
    { label: 'originals · blood-ttfx', items: state.effects.filter((fx) => fx.origin === 'original') },
  ];
  for (const group of groups) {
    if (!group.items.length) continue;
    const og = document.createElement('optgroup');
    og.label = group.label;
    for (const fx of group.items) {
      const opt = document.createElement('option');
      opt.value = fx.id;
      opt.textContent = `${fx.id} — ${cleanLabel(fx.blurb || '', 60)}`;
      og.appendChild(opt);
    }
    sel.appendChild(og);
  }
}

async function applyHashRecipe(hash, isInitial) {
  const seq = ++state.hashApplySeq;
  try {
    const recipe = await decodeRecipe(hash);
    if (seq !== state.hashApplySeq) return;
    if (!state.byId.has(recipe.effect)) {
      throw new Error(`unknown effect "${recipe.effect}" in this build`);
    }
    state.activeLook = null;
    updateLooks();
    fillForm(recipe, null);
    showGlobalAlert('');
    refresh(true);
  } catch (err) {
    if (seq !== state.hashApplySeq) return;
    const msg = err && err.message ? err.message : String(err);
    showGlobalAlert(`invalid recipe link: ${msg} — ${isInitial ? 'loaded the default preset instead' : 'keeping the current recipe'}.`);
    if (isInitial) {
      const fallback = state.fallbackRecipe;
      state.activeLook = null;
      updateLooks();
      fillForm(fallback, null);
      refresh(true);
    }
  }
}

async function init() {
  cacheRefs();
  const bootParams = new URLSearchParams(location.search);
  const directHash = !!(location.hash && location.hash.indexOf('#r=') === 0);
  if (directHash || bootParams.has('effect')) document.body.classList.add('direct-load');
  populateStaticSelects();
  bindFullscreen();
  state.reduced = watchReducedMotion((matches) => {
    if (matches && state.player && state.player.playing) {
      state.player.pause();
      state.player.showFinal();
      setStatus(`reduced motion enabled — final frame of ${state.player.total}`);
    }
  });

  const [effectsRes, galleryRes] = await Promise.allSettled([
    loadJson('data/effects.json'),
    loadJson('data/gallery.json'),
  ]);

  if (effectsRes.status !== 'fulfilled') {
    const msg = effectsRes.reason && effectsRes.reason.message ? effectsRes.reason.message : 'could not load data/effects.json';
    showGlobalAlert(`the playground could not load the effect manifest: ${msg}`);
    setStatus('manifest unavailable');
    for (const id of ['effect-sel', 'copy-link', 'copy-cli', 'copy-embed', 'dl-ttfx', 'dl-html', 'dl-json', 'surprise-btn']) {
      if (refs[id]) refs[id].disabled = true;
    }
    return;
  }

  const manifest = effectsRes.value;
  state.effects = Array.isArray(manifest && manifest.effects) ? manifest.effects : [];
  if (!state.effects.length) {
    showGlobalAlert('the effect manifest is empty — cannot start the playground.');
    setStatus('manifest unavailable');
    return;
  }
  for (const fx of state.effects) state.byId.set(fx.id, fx);

  const gallery = galleryRes.status === 'fulfilled' && galleryRes.value ? galleryRes.value : null;
  state.gallery = gallery;
  let featured = null;
  if (gallery && gallery.featured) {
    featured = gallery.featured;
    if (!state.byId.has(featured.effect)) featured = null;
  }
  state.looks = buildLookCatalog(gallery);
  buildLooks();
  state.fallbackRecipe = featured ? recipeFromGalleryItem(featured) : recipeFromEffectDefault(state.effects[0]);

  populateEffectSelect();
  bindForm();
  bindArtControls();
  bindShareActions();

  state.player = new Player({
    pre: refs.term,
    onFrame: onPlayerFrame,
    onState: onPlayerState,
    loop: refs['loop-chk'].checked,
  });
  bindPlayerControls();
  bindPlayerShortcuts(state.player, { fullscreen: togglePreviewFullscreen });
  observeVisibility(refs.screen, (visible) => {
    state.visible = visible;
    if (state.player) state.player.setVisible(visible);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.player) state.player.setVisible(false);
    else if (!document.hidden && state.player) state.player.setVisible(state.visible);
  });

  // Initial recipe priority: fragment recipe > ?effect= > featured Ravenwood > first effect.
  let handledHash = false;
  if (location.hash && location.hash.indexOf('#r=') === 0) {
    handledHash = true;
    await applyHashRecipe(location.hash, true);
  } else {
    const eff = bootParams.get('effect');
    let initial = state.fallbackRecipe;
    state.activeLook = null;
    if (eff && state.byId.has(eff)) {
      initial = recipeFromEffectDefault(state.byId.get(eff));
    } else if (featured) {
      const featuredLookId = featured.id || 'featured';
      if (state.looks.some((look) => look.id === featuredLookId)) state.activeLook = featuredLookId;
    }
    updateLooks();
    fillForm(initial, null);
    refresh(true);
  }
  if (!handledHash) showGlobalAlert('');

  window.addEventListener('hashchange', () => {
    if (location.hash && location.hash.indexOf('#r=') === 0) {
      applyHashRecipe(location.hash, false);
    }
  });

  window.addEventListener('pagehide', () => {
    if (state.player) state.player.destroy();
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
