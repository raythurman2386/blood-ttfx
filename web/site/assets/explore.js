// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Explore page: featured Ravenwood showcase, curated gallery with filters,
// single live preview at a time, and the 39-effect catalog.

import { encodeRecipe, normalizeRecipe, recipeToRequest } from './recipe.js';
import { finalPlainText } from './sgr.js';
import { Player, observeVisibility } from './player.js';
import { loadEngine } from './engine.js';
import {
  $, cleanLabel, loadJson, watchReducedMotion, announce,
} from './ui.js';

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  if (props.className) node.className = props.className;
  if (props.text != null) node.textContent = String(props.text);
  if (props.attrs) {
    for (const [k, v] of Object.entries(props.attrs)) {
      if (v === false || v == null) continue;
      node.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for (const child of children) {
    if (child != null) node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function itemToRecipe(item, extra = {}) {
  return normalizeRecipe({
    v: 1,
    effect: item.effect,
    title: item.title || item.effect,
    text: item.text || '',
    seed: String(item.seed ?? 42),
    fps: item.fps || 60,
    cols: item.cols || 80,
    rows: item.rows || 24,
    max_frames: item.max_frames ?? 3000,
    no_color: !!item.no_color,
    wrap_text: !!item.wrap_text,
    xterm_colors: !!item.xterm_colors,
    anchor_canvas: item.anchor_canvas || (item.art ? 'c' : 'sw'),
    anchor_text: item.anchor_text || (item.art ? 'c' : 'sw'),
    options: Array.isArray(item.options) ? item.options.slice() : [],
    art: item.art,
    ...extra,
  });
}

function setPrompt(bar, effect, seed) {
  bar.textContent = '';
  bar.appendChild(el('b', { text: '$' }));
  bar.appendChild(document.createTextNode(` ttfx ${cleanLabel(effect, 32)} --seed ${cleanLabel(String(seed), 24)}`));
}

// Fit the static source poster to its own text box (in cells) so short
// gallery texts stay readable instead of shrinking to the 80x24 canvas scale.
function posterFit(text, cols, rows) {
  const lines = String(text == null ? '' : text).split('\n');
  let maxCols = 1;
  for (const line of lines) {
    const n = Array.from(line).length;
    if (n > maxCols) maxCols = n;
  }
  const fitCols = Math.min(cols, Math.max(maxCols, 4));
  const fitRows = Math.min(rows, Math.max(lines.length, 2));
  return { cols: fitCols, rows: fitRows };
}

export function setupFeatured(featured, reduced) {
  const term = $('#featured-term');
  const screen = $('#featured-screen');
  const playBtn = $('#featured-play');
  const finalBtn = $('#featured-final');
  const frameEl = $('#featured-frame');
  const statusEl = $('#featured-status');
  const noteEl = $('#featured-note');
  const openLink = $('#featured-open');
  if (!term || !playBtn || !screen) return;

  const title = cleanLabel(featured.title || 'Ravenwood × ttfx', 80);
  const effect = cleanLabel(featured.effect || 'waves', 32);
  const recipe = itemToRecipe(featured, { title });
  const cols = recipe.cols;
  const rows = recipe.rows;
  const fps = recipe.fps;

  term.style.setProperty('--cols', String(cols));
  term.style.setProperty('--rows', String(rows));
  term.textContent = recipe.text;
  screen.setAttribute('aria-label', `featured preview: ${title} (${effect})`);
  const titleEl = $('#featured-title');
  if (titleEl) titleEl.textContent = title;
  const subEl = $('#featured-sub');
  if (subEl) subEl.textContent = cleanLabel(featured.subtitle || featured.blurb || '', 120);
  const metaEl = $('#featured-meta');
  if (metaEl) metaEl.textContent = `${cols} × ${rows} · ${fps} fps`;
  const bar = $('.term-bar .prompt', $('#featured'));
  if (bar) setPrompt(bar, effect, recipe.seed);

  const semanticEl = $('#featured-semantic');
  if (semanticEl) semanticEl.textContent = recipe.text;

  const tagsEl = $('#featured-tags');
  if (tagsEl) {
    tagsEl.textContent = '';
    for (const tag of ['waves', 'ravenwood', 'gradient', 'motion']) {
      tagsEl.appendChild(el('span', { className: 'pill', text: tag }));
    }
  }

  if (openLink) {
    encodeRecipe(recipe).then((frag) => {
      openLink.href = 'play.html' + frag;
    }).catch(() => { openLink.href = 'play.html?effect=' + encodeURIComponent(recipe.effect); });
  }

  let player = null;
  let engine = null;
  let loaded = false;
  let loading = false;
  let visible = true;
  let destroyed = false;
  playBtn.disabled = false;
  finalBtn.disabled = false;
  playBtn.textContent = 'play';
  finalBtn.textContent = 'final frame';

  function updateFrame(index, total) {
    if (frameEl) frameEl.textContent = total > 0 ? `frame ${index + 1} / ${total}` : 'poster';
  }

  function updateState(state) {
    const playing = state === 'playing';
    playBtn.textContent = playing ? 'pause' : 'play';
    playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    if (state === 'playing') statusEl.textContent = `playing once · ${player ? player.total : 0} frames`;
    else if (state === 'done') statusEl.textContent = 'played once — press play to replay';
    else if (state === 'paused' && !reduced.matches()) statusEl.textContent = 'paused';
    else if (state === 'still') statusEl.textContent = '1 frame · still';
  }

  function showPoster() {
    term.classList.add('term-poster');
    if (!loaded) term.textContent = recipe.text;
    frameEl.textContent = 'poster';
  }

  async function ensureLoaded() {
    if (loaded && player) return player;
    if (loading) return null;
    loading = true;
    playBtn.disabled = true;
    finalBtn.disabled = true;
    playBtn.textContent = 'loading…';
    statusEl.textContent = 'loading wasm engine and rendering frames…';
    try {
      engine = engine || await loadEngine();
      const result = await engine.renderAll(recipeToRequest(recipe));
      if (destroyed) return null;
      const frames = result && Array.isArray(result.frames) ? result.frames : [];
      if (!frames.length) throw new Error('engine returned no frames');
      player = new Player({
        pre: term,
        fps,
        onFrame: updateFrame,
        onState: updateState,
        onStatus: (msg) => { if (msg.startsWith('played to the end')) statusEl.textContent = 'played once — press play to replay'; },
      });
      loaded = true;
      playBtn.disabled = false;
      finalBtn.disabled = false;
      term.classList.remove('term-poster');
      if (semanticEl) semanticEl.textContent = finalPlainText(frames);
      const motionOk = !reduced.matches();
      player.setFrames(frames, {
        fps,
        startAt: motionOk ? 'first' : 'last',
        autoplay: false,
        loop: false,
      });
      player.setVisible(visible);
      if (!motionOk) {
        if (frames.length === 1) {
          statusEl.textContent = '1 frame · still';
          playBtn.textContent = 'still';
          playBtn.disabled = true;
        } else {
          statusEl.textContent = `final frame of ${frames.length} — press play to animate`;
          playBtn.textContent = 'play';
        }
        playBtn.setAttribute('aria-pressed', 'false');
      } else if (frames.length === 1) {
        statusEl.textContent = '1 frame · still';
        playBtn.textContent = 'still';
        playBtn.disabled = true;
        playBtn.setAttribute('aria-pressed', 'false');
      } else {
        statusEl.textContent = `rendered ${frames.length} frames — press play`;
      }
      if (noteEl) noteEl.textContent = `live wasm preview · ${frames.length} frames · ${cols} × ${rows} · ${fps} fps · seed ${recipe.seed}`;
      return player;
    } catch (err) {
      if (destroyed) return null;
      const msg = err && err.message ? err.message : String(err);
      statusEl.textContent = 'engine unavailable — showing source poster';
      if (noteEl) noteEl.textContent = msg + ' — the source poster stays visible; the CLI command on play.html still works.';
      playBtn.disabled = false;
      playBtn.textContent = 'retry';
      playBtn.setAttribute('aria-pressed', 'false');
      finalBtn.disabled = false;
      showPoster();
      loaded = false;
      player = null;
      return null;
    } finally {
      loading = false;
    }
  }

  playBtn.addEventListener('click', async () => {
    const p = await ensureLoaded();
    if (!p) return;
    p.toggle();
  });

  finalBtn.addEventListener('click', async () => {
    if (!loaded || !player) {
      const p = await ensureLoaded();
      if (!p) return;
      p.showFinal();
      statusEl.textContent = `final frame of ${player.total}`;
      return;
    }
    player.showFinal();
    statusEl.textContent = `final frame of ${player.total}`;
  });

  observeVisibility(screen, (isVisible) => {
    visible = isVisible;
    if (player) player.setVisible(isVisible);
  });

  return {
    onReducedMotionChange(matches) {
      if (matches && player && player.playing) {
        player.pause();
        player.showFinal();
        statusEl.textContent = 'reduced motion enabled — showing final frame';
      }
    },
    destroy() {
      destroyed = true;
      if (player) player.destroy();
    },
  };
}

export function setupGallery(items, reduced) {
  const grid = $('#gallery-grid');
  const countEl = $('#gallery-count');
  const totalEl = $('#gallery-total');
  const emptyEl = $('#gallery-empty');
  const errorEl = $('#gallery-error');
  const form = $('#gallery-filters');
  const qInput = $('#gallery-q');
  const effectSel = $('#gallery-effect');
  const tagSel = $('#gallery-tag');
  const clearBtn = $('#gallery-clear');
  const emptyClearBtn = $('#gallery-empty-clear');
  if (!grid) return;

  const cleanItems = items.map((it) => ({
    ...it,
    id: cleanLabel(it.id, 64),
    title: cleanLabel(it.title || it.effect || 'untitled', 90),
    effect: cleanLabel(it.effect || '', 32),
    blurb: cleanLabel(it.blurb || '', 140),
    tags: Array.isArray(it.tags) ? it.tags.map((t) => cleanLabel(t, 24)).filter(Boolean) : [],
    text: typeof it.text === 'string' ? it.text : '',
  }));

  let active = null; // { card, player, screen, pre, btn, statusEl, recipe, frames, stopObserve }
  let engine = null;

  const effects = Array.from(new Set(cleanItems.map((it) => it.effect).filter(Boolean))).sort();
  const tags = Array.from(new Set(cleanItems.flatMap((it) => it.tags))).sort();
  for (const name of effects) effectSel.appendChild(el('option', { text: name, attrs: { value: name } }));
  for (const name of tags) tagSel.appendChild(el('option', { text: name, attrs: { value: name } }));
  if (totalEl) totalEl.textContent = `${cleanItems.length} curated presets · 39 effects in the catalog`;

  function stopActive(restorePoster = true) {
    if (!active) return;
    const a = active;
    active = null;
    if (a.token) a.token.cancelled = true;
    if (a.stopObserve) a.stopObserve();
    if (a.player) a.player.destroy();
    a.card.dataset.playing = 'false';
    a.screen.classList.remove('is-live');
    a.btn.disabled = false;
    a.btn.textContent = 'play';
    a.btn.setAttribute('aria-pressed', 'false');
    a.btn.setAttribute('aria-label', `play preview: ${a.recipe.title}`);
    if (restorePoster) {
      a.pre.classList.add('term-thumb');
      a.pre.classList.remove('term-poster');
      a.pre.textContent = a.recipe.text;
      a.pre.style.setProperty('--cols', String(a.recipe.cols));
      a.pre.style.setProperty('--rows', String(a.recipe.rows));
      a.statusEl.textContent = '';
    }
  }

  function applyFilters() {
    const q = (qInput.value || '').trim().toLowerCase();
    const eff = effectSel.value;
    const tag = tagSel.value;
    return cleanItems.filter((it) => {
      if (eff && it.effect !== eff) return false;
      if (tag && !it.tags.includes(tag)) return false;
      if (!q) return true;
      const hay = `${it.title} ${it.effect} ${it.blurb} ${it.tags.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function renderCards(list) {
    stopActive(false);
    grid.textContent = '';
    for (const item of list) {
      const recipe = itemToRecipe(item);
      const card = el('article', { className: 'gcard', attrs: { 'data-id': item.id } });
      card.dataset.playing = 'false';

      const head = el('div', { className: 'gcard-head' });
      const headText = el('div');
      const h3 = el('h3', { className: 'gcard-title' });
      const titleLink = el('a', { text: item.title, attrs: { href: `effect.html?id=${encodeURIComponent(item.effect)}` } });
      h3.appendChild(titleLink);
      headText.appendChild(h3);
      headText.appendChild(el('p', { className: 'gcard-blurb', text: item.blurb || item.effect }));
      head.appendChild(headText);
      const effPill = el('a', { className: 'pill pill-origin', text: item.effect, attrs: { href: `effect.html?id=${encodeURIComponent(item.effect)}`, 'aria-label': `effect docs: ${item.effect}` } });
      head.appendChild(effPill);
      card.appendChild(head);

      const frame = el('div', { className: 'term-frame' });
      const bar = el('div', { className: 'term-bar' });
      const prompt = el('span', { className: 'prompt' });
      setPrompt(prompt, item.effect, recipe.seed);
      bar.appendChild(prompt);
      bar.appendChild(el('span', { className: 'term-meta', text: `${recipe.cols} × ${recipe.rows} · ${recipe.fps} fps` }));
      frame.appendChild(bar);

      const screen = el('div', {
        className: 'screen',
        attrs: { role: 'img', 'aria-label': `preview: ${item.title}` },
      });
      const pre = el('pre', {
        className: 'term term-thumb',
        text: recipe.text,
        attrs: { 'aria-hidden': 'true' },
      });
      const fit = posterFit(recipe.text, recipe.cols, recipe.rows);
      pre.style.setProperty('--cols', String(recipe.cols));
      pre.style.setProperty('--rows', String(recipe.rows));
      pre.style.setProperty('--fit-cols', String(fit.cols));
      pre.style.setProperty('--fit-rows', String(fit.rows));
      screen.appendChild(pre);
      frame.appendChild(screen);
      card.appendChild(frame);

      if (item.tags.length) {
        const tagsWrap = el('div', { className: 'tags' });
        for (const t of item.tags) tagsWrap.appendChild(el('span', { className: 'pill', text: t }));
        card.appendChild(tagsWrap);
      }

      const meta = el('div', { className: 'gcard-meta' });
      meta.appendChild(el('span', { text: `seed ${recipe.seed}` }));
      meta.appendChild(el('span', { text: `${recipe.options.length} option tokens` }));
      card.appendChild(meta);

      const actions = el('div', { className: 'gcard-actions' });
      const playBtn = el('button', {
        className: 'btn btn-sm btn-primary',
        text: 'play',
        attrs: { type: 'button', 'aria-pressed': 'false', 'aria-label': `play preview: ${item.title}` },
      });
      const remixBtn = el('button', {
        className: 'btn btn-sm',
        text: 'remix',
        attrs: { type: 'button', 'aria-label': `open ${item.title} in playground` },
      });
      actions.appendChild(playBtn);
      actions.appendChild(remixBtn);
      card.appendChild(actions);

      const statusEl = el('p', { className: 'gcard-status' });
      card.appendChild(statusEl);

      playBtn.addEventListener('click', () => toggleCard(item, recipe, { card, screen, pre, btn: playBtn, statusEl }));
      remixBtn.addEventListener('click', async () => {
        try {
          const frag = await encodeRecipe(recipe);
          window.location.href = 'play.html' + frag;
        } catch (err) {
          statusEl.textContent = 'could not build recipe link: ' + (err && err.message ? err.message : String(err));
        }
      });

      grid.appendChild(card);
    }
  }

  function updateCardButton(a, playing, label) {
    a.btn.textContent = label || (playing ? 'pause' : 'play');
    a.btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    const action = playing || label === 'pause' ? 'pause'
      : label === 'replay' ? 'replay'
        : label === 'retry' ? 'retry' : 'play';
    a.btn.setAttribute('aria-label', `${action} preview: ${a.recipe.title}`);
  }

  async function toggleCard(item, recipe, nodes) {
    // Clicking the active card toggles play/pause; a failed active card retries cleanly.
    if (active && active.card === nodes.card) {
      if (active.player) {
        active.player.toggle();
        return;
      }
      stopActive(true);
    }
    stopActive(true);
    const a = {
      card: nodes.card,
      screen: nodes.screen,
      pre: nodes.pre,
      btn: nodes.btn,
      statusEl: nodes.statusEl,
      recipe,
      player: null,
      frames: null,
      stopObserve: null,
      offscreenPaused: false,
      offscreenResume: false,
    };
    active = a;
    nodes.card.dataset.playing = 'true';
    nodes.btn.disabled = true;
    nodes.btn.textContent = 'loading…';
    nodes.statusEl.textContent = 'loading wasm engine…';
    const token = { cancelled: false };
    a.token = token;
    try {
      engine = engine || await loadEngine();
      const result = await engine.renderAll(recipeToRequest(recipe));
      if (token.cancelled || active !== a) return;
      const frames = result && Array.isArray(result.frames) ? result.frames : [];
      if (!frames.length) throw new Error('engine returned no frames');
      a.frames = frames;
      nodes.screen.classList.add('is-live');
      nodes.pre.classList.remove('term-thumb', 'term-poster');
      nodes.pre.style.setProperty('--cols', String(recipe.cols));
      nodes.pre.style.setProperty('--rows', String(recipe.rows));
      const player = new Player({
        pre: nodes.pre,
        fps: recipe.fps,
        onFrame: (idx, total) => {
          if (player.playing) nodes.statusEl.textContent = `playing · frame ${idx + 1} / ${total}`;
        },
        onState: (state) => {
          if (active !== a) return;
          if (state === 'playing') {
            nodes.card.dataset.playing = 'true';
            updateCardButton(a, true);
            nodes.statusEl.textContent = `playing · ${frames.length} frames`;
          } else if (state === 'done') {
            nodes.card.dataset.playing = 'false';
            updateCardButton(a, false, 'replay');
            nodes.statusEl.textContent = `played once · press play to replay`;
          } else if (state === 'paused') {
            nodes.card.dataset.playing = 'false';
            updateCardButton(a, false);
            if (!a.offscreenPaused) {
              nodes.statusEl.textContent = reduced.matches()
                ? 'final frame · press play to animate'
                : `paused · frame ${player.index + 1} / ${frames.length}`;
            }
          } else if (state === 'still') {
            nodes.card.dataset.playing = 'false';
            updateCardButton(a, false);
            nodes.statusEl.textContent = '1 frame · still';
          } else if (state === 'empty') {
            nodes.card.dataset.playing = 'false';
            updateCardButton(a, false);
            nodes.statusEl.textContent = '';
          }
        },
      });
      a.player = player;
      nodes.btn.disabled = false;
      const motionOk = !reduced.matches();
      player.setFrames(frames, {
        fps: recipe.fps,
        startAt: motionOk ? 'first' : 'last',
        autoplay: motionOk,
        loop: false,
      });
      if (!motionOk) {
        updateCardButton(a, false);
        nodes.statusEl.textContent = frames.length === 1
          ? '1 frame · still'
          : 'final frame · press play to animate';
      }
      a.stopObserve = observeVisibility(nodes.screen, (visible) => {
        if (!a.player) return;
        if (!visible) {
          a.player.setVisible(false);
          if (a.player.playing) {
            a.offscreenPaused = true;
            a.offscreenResume = true;
            a.player.pause();
            nodes.card.dataset.playing = 'false';
            updateCardButton(a, false);
            nodes.statusEl.textContent = 'paused (offscreen)';
          }
        } else {
          a.player.setVisible(true);
          if (a.offscreenPaused) {
            a.offscreenPaused = false;
            const shouldResume = a.offscreenResume && !reduced.matches();
            a.offscreenResume = false;
            if (shouldResume) {
              a.player.play();
            } else {
              updateCardButton(a, false);
              nodes.statusEl.textContent = reduced.matches()
                ? 'final frame · press play to animate'
                : `paused · frame ${a.player.index + 1} / ${frames.length}`;
            }
          }
        }
      });
    } catch (err) {
      if (token.cancelled || active !== a) return;
      if (a.stopObserve) {
        a.stopObserve();
        a.stopObserve = null;
      }
      active = null;
      nodes.pre.classList.add('term-thumb');
      nodes.pre.classList.remove('term-poster');
      nodes.pre.textContent = recipe.text;
      nodes.pre.style.setProperty('--cols', String(recipe.cols));
      nodes.pre.style.setProperty('--rows', String(recipe.rows));
      nodes.btn.disabled = false;
      updateCardButton(a, false, 'retry');
      nodes.statusEl.textContent = 'engine unavailable: ' + (err && err.message ? err.message : String(err));
      nodes.card.dataset.playing = 'false';
      nodes.screen.classList.remove('is-live');
    }
  }

  function apply() {
    const list = applyFilters();
    renderCards(list);
    if (countEl) countEl.textContent = `showing ${list.length} of ${cleanItems.length} presets`;
    if (emptyEl) emptyEl.hidden = list.length !== 0;
    if (grid) grid.hidden = list.length === 0;
  }

  function clearFilters() {
    qInput.value = '';
    effectSel.value = '';
    tagSel.value = '';
    apply();
    announce(countEl, `filters cleared — showing all ${cleanItems.length} presets`);
  }

  form.addEventListener('submit', (ev) => ev.preventDefault());
  qInput.addEventListener('input', apply);
  effectSel.addEventListener('change', apply);
  tagSel.addEventListener('change', apply);
  clearBtn.addEventListener('click', clearFilters);
  emptyClearBtn.addEventListener('click', clearFilters);

  apply();

  return {
    onReducedMotionChange(matches) {
      if (matches && active && active.player && active.player.playing) {
        active.offscreenPaused = false;
        active.offscreenResume = false;
        active.player.pause();
        active.player.showFinal();
        active.card.dataset.playing = 'false';
        updateCardButton(active, false);
        active.statusEl.textContent = `reduced motion enabled — final frame · ${active.frames.length} frames`;
      }
    },
    destroy() {
      stopActive(false);
    },
  };
}

export function setupEffects(effects, presetsTotal) {
  const grid = $('#effects-grid');
  const countEl = $('#effects-count');
  if (!grid) return;
  grid.textContent = '';
  for (const fx of effects) {
    const id = cleanLabel(fx.id, 40);
    const origin = fx.origin === 'original' ? 'original' : 'ttfx';
    const link = el('a', {
      className: 'ecard',
      attrs: { href: `effect.html?id=${encodeURIComponent(id)}` },
    });
    const top = el('span', { className: 'ecard-top' });
    top.appendChild(el('span', { className: 'ecard-name', text: id }));
    top.appendChild(el('span', { className: 'ecard-origin', text: origin }));
    link.appendChild(top);
    link.appendChild(el('span', { className: 'ecard-blurb', text: cleanLabel(fx.blurb || '', 90) }));
    const nPresets = Array.isArray(fx.presets) ? fx.presets.length : 0;
    const nFlags = Array.isArray(fx.flags) ? fx.flags.length : 0;
    link.appendChild(el('span', { className: 'ecard-meta', text: `${nPresets} presets · ${nFlags} flags` }));
    grid.appendChild(link);
  }
  if (countEl) countEl.textContent = `${effects.length} effects · ${presetsTotal} presets`;
}

async function main() {
  const reduced = watchReducedMotion((matches) => {
    if (featuredCtl) featuredCtl.onReducedMotionChange(matches);
    if (galleryCtl) galleryCtl.onReducedMotionChange(matches);
  });
  let featuredCtl = null;
  let galleryCtl = null;

  const [effectsRes, galleryRes] = await Promise.allSettled([
    loadJson('data/effects.json'),
    loadJson('data/gallery.json'),
  ]);

  if (effectsRes.status === 'fulfilled') {
    const data = effectsRes.value;
    const effects = Array.isArray(data && data.effects) ? data.effects : [];
    const presetsTotal = effects.reduce((n, fx) => n + (Array.isArray(fx.presets) ? fx.presets.length : 0), 0);
    try {
      setupEffects(effects, presetsTotal);
    } catch (err) {
      const box = $('#effects-error');
      if (box) { box.hidden = false; box.textContent = 'could not build effect catalog: ' + (err && err.message ? err.message : String(err)); }
    }
  } else {
    const box = $('#effects-error');
    if (box) {
      box.hidden = false;
      box.textContent = (effectsRes.reason && effectsRes.reason.message) || 'could not load the effect manifest';
    }
    const countEl = $('#effects-count');
    if (countEl) countEl.textContent = 'manifest unavailable';
  }

  if (galleryRes.status === 'fulfilled') {
    const data = galleryRes.value;
    const items = Array.isArray(data && data.items) ? data.items : [];
    try {
      galleryCtl = setupGallery(items, reduced);
    } catch (err) {
      const box = $('#gallery-error');
      if (box) { box.hidden = false; box.textContent = 'could not build gallery: ' + (err && err.message ? err.message : String(err)); }
    }
    if (data && data.featured) {
      try {
        featuredCtl = setupFeatured(data.featured, reduced);
      } catch (err) {
        const box = $('#gallery-error');
        if (box) { box.hidden = false; box.textContent = 'could not build featured showcase: ' + (err && err.message ? err.message : String(err)); }
      }
    }
  } else {
    const box = $('#gallery-error');
    if (box) {
      box.hidden = false;
      box.textContent = (galleryRes.reason && galleryRes.reason.message) || 'could not load the gallery manifest';
    }
    const countEl = $('#gallery-count');
    if (countEl) countEl.textContent = 'gallery unavailable';
    const totalEl = $('#gallery-total');
    if (totalEl) totalEl.textContent = 'gallery unavailable';
    const playBtn = $('#featured-play');
    if (playBtn) { playBtn.disabled = true; playBtn.textContent = 'unavailable'; }
  }

  // Expose cleanup for bfcache/pagehide hygiene.
  window.addEventListener('pagehide', () => {
    if (featuredCtl) featuredCtl.destroy();
    if (galleryCtl) galleryCtl.destroy();
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
  else main();
}
