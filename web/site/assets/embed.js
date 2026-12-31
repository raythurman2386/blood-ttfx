// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Chrome-free embed player. Reads a recipe from #r=... or ?r=..., renders with
// the real wasm bridge, and never autoplays under prefers-reduced-motion.

import { decodeRecipe, encodeRecipe, recipeToRequest } from './recipe.js';
import { finalPlainText } from './sgr.js';
import {
  Player, bindPlayerShortcuts, observeVisibility, toggleFullscreen,
} from './player.js';
import { loadEngine } from './engine.js';
import {
  $, cleanLabel, loadJson, watchReducedMotion, copyText, downloadBlob, downloadText, basenameForFile,
} from './ui.js';

// A recipe lives in the URL fragment: changing it in the same tab is a new embed.
window.addEventListener('hashchange', () => {
  if (location.hash && location.hash.indexOf('#r=') === 0) window.location.reload();
});

const els = {};

function cache() {
  for (const id of [
    'embed-root', 'embed-error', 'embed-error-msg', 'embed-player', 'embed-title', 'embed-meta',
    'embed-screen', 'embed-term', 'embed-play', 'embed-restart', 'embed-loop', 'embed-speed',
    'embed-frame', 'embed-fullscreen', 'embed-status', 'embed-engine-error', 'embed-semantic',
    'embed-copy-text', 'embed-dl-ttfx', 'embed-dl-html', 'embed-open',
  ]) els[id] = document.getElementById(id);
}

function showFatal(message, title = 'ttfx embed — invalid recipe') {
  if (els['embed-error-msg']) els['embed-error-msg'].textContent = message;
  if (els['embed-error']) els['embed-error'].hidden = false;
  if (els['embed-player']) els['embed-player'].hidden = true;
  document.title = title;
}

function setStatus(text) {
  if (els['embed-status']) els['embed-status'].textContent = text;
}

function setEngineError(message) {
  const box = els['embed-engine-error'];
  if (!box) return;
  if (!message) {
    box.hidden = true;
    box.textContent = '';
  } else {
    box.hidden = false;
    box.textContent = message;
  }
}

async function main() {
  cache();
  const params = new URLSearchParams(location.search);
  if (params.get('chrome') === '0') document.body.classList.add('no-chrome');
  if (params.get('bg') === 'transparent') {
    document.documentElement.classList.add('bg-transparent');
    document.body.classList.add('bg-transparent');
  }

  const loopParam = params.get('loop') === '1';
  const autoplayParam = params.get('autoplay') !== '0';
  const speedRaw = params.get('speed') || '1';
  const initialSpeed = ['0.5', '1', '2'].includes(speedRaw) ? parseFloat(speedRaw) : 1;

  let raw = null;
  if (location.hash && location.hash.indexOf('#r=') === 0) raw = location.hash;
  else if (params.get('r')) raw = 'r=' + params.get('r');

  if (!raw) {
    showFatal('no recipe in this link — add a #r=... recipe fragment, or open the playground to create a shareable embed.');
    return;
  }

  let recipe;
  try {
    recipe = await decodeRecipe(raw);
  } catch (err) {
    showFatal('this recipe link is invalid: ' + (err && err.message ? err.message : String(err)));
    return;
  }

  let knownEffects = null;
  try {
    const manifest = await loadJson('data/effects.json');
    const list = Array.isArray(manifest && manifest.effects) ? manifest.effects : [];
    knownEffects = new Set(list.map((fx) => fx && fx.id).filter((id) => typeof id === 'string'));
  } catch {
    knownEffects = null; // fall back to the engine's own validation if the manifest is unavailable
  }
  if (knownEffects && !knownEffects.has(recipe.effect)) {
    showFatal(
      `unknown effect “${cleanLabel(recipe.effect, 40)}” — this recipe references an effect that is not available in this build.`,
      'ttfx embed — unknown effect',
    );
    return;
  }

  const title = cleanLabel(recipe.title || recipe.effect, 120);
  const effect = cleanLabel(recipe.effect, 40);
  document.title = `${title} — ttfx embed`;
  els['embed-title'].textContent = title;
  els['embed-player'].hidden = false;
  els['embed-error'].hidden = true;

  const meta = els['embed-meta'];
  meta.textContent = '';
  const pill = document.createElement('span');
  pill.className = 'pill pill-origin';
  pill.textContent = effect;
  meta.appendChild(pill);
  meta.appendChild(document.createTextNode(` seed ${recipe.seed} · ${recipe.cols} × ${recipe.rows} · ${recipe.fps} fps`));

  const screen = els['embed-screen'];
  const term = els['embed-term'];
  screen.setAttribute('aria-label', `terminal animation: ${title} (${effect})`);
  term.style.setProperty('--cols', String(recipe.cols));
  term.style.setProperty('--rows', String(recipe.rows));
  term.classList.add('term-poster');
  term.textContent = recipe.text;
  els['embed-semantic'].textContent = recipe.text;

  els['embed-loop'].checked = loopParam;
  els['embed-speed'].value = ['0.5', '1', '2'].includes(String(initialSpeed)) ? String(initialSpeed) : '1';

  try {
    const frag = await encodeRecipe(recipe);
    els['embed-open'].href = 'play.html' + frag;
  } catch {
    els['embed-open'].href = 'play.html?effect=' + encodeURIComponent(recipe.effect);
  }

  const reduced = watchReducedMotion((matches) => {
    if (matches && player && player.playing) {
      player.pause();
      player.showFinal();
      setStatus(`reduced motion enabled — final frame of ${player.total}`);
    }
  });

  let player = null;
  let engine = null;
  let frames = [];
  let visible = true;

  player = new Player({
    pre: term,
    fps: recipe.fps,
    speed: initialSpeed,
    loop: loopParam,
    onFrame(index, total) {
      const shown = total > 0 ? index + 1 : 0;
      els['embed-frame'].textContent = `frame ${shown} / ${total}`;
    },
    onState(stateName) {
      const total = player.total;
      const playing = stateName === 'playing';
      const single = total === 1;
      els['embed-play'].disabled = total === 0 || single;
      els['embed-restart'].disabled = total <= 1;
      els['embed-play'].textContent = playing ? 'pause' : (single ? 'still' : 'play');
      els['embed-play'].setAttribute('aria-pressed', playing ? 'true' : 'false');
      if (stateName === 'playing') setStatus(`playing · ${total} frames`);
      else if (stateName === 'done') setStatus(`played to the end · ${total} frames — press play to replay`);
      else if (stateName === 'paused') setStatus(`paused at frame ${player.index + 1} / ${total}`);
      else if (stateName === 'still') setStatus('1 frame · still');
      else setStatus('no frames');
    },
  });

  function updateFullscreenUi() {
    const btn = els['embed-fullscreen'];
    if (!btn) return;
    const supported = typeof document.documentElement.requestFullscreen === 'function' && document.fullscreenEnabled !== false;
    if (!supported) {
      btn.disabled = true;
      btn.setAttribute('aria-pressed', 'false');
      btn.title = 'fullscreen is not available in this browser';
      return;
    }
    const active = document.fullscreenElement === els['embed-root'];
    btn.disabled = false;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.textContent = active ? 'exit fullscreen' : 'fullscreen';
    btn.title = active ? 'exit fullscreen (f)' : 'toggle fullscreen (f)';
  }

  async function toggleEmbedFullscreen() {
    await toggleFullscreen(els['embed-root']);
    updateFullscreenUi();
  }

  updateFullscreenUi();
  document.addEventListener('fullscreenchange', updateFullscreenUi);
  document.addEventListener('fullscreenerror', updateFullscreenUi);

  bindPlayerShortcuts(player, {
    scope: els['embed-root'],
    fullscreen: () => { void toggleEmbedFullscreen(); },
  });
  observeVisibility(screen, (isVisible) => {
    visible = isVisible;
    player.setVisible(isVisible);
  });

  els['embed-play'].addEventListener('click', () => {
    if (player.total <= 1) return;
    player.toggle();
  });
  els['embed-restart'].addEventListener('click', () => {
    if (player.total === 0) return;
    player.restart();
  });
  els['embed-loop'].addEventListener('change', () => player.setLoop(els['embed-loop'].checked));
  els['embed-speed'].addEventListener('change', () => {
    const s = parseFloat(els['embed-speed'].value);
    player.setSpeed(Number.isFinite(s) && s > 0 ? s : 1);
  });
  els['embed-fullscreen'].addEventListener('click', () => { void toggleEmbedFullscreen(); });

  async function ensureEngine() {
    engine = engine || await loadEngine();
    return engine;
  }

  els['embed-copy-text'].addEventListener('click', async () => {
    const text = frames.length ? finalPlainText(frames) : recipe.text;
    await copyText(text, els['embed-status'], 'final text copied to clipboard');
  });

  els['embed-dl-ttfx'].addEventListener('click', async () => {
    const btn = els['embed-dl-ttfx'];
    btn.disabled = true;
    setStatus('rendering .ttfx cartridge…');
    try {
      const eng = await ensureEngine();
      const bytes = await eng.exportTtfx(recipeToRequest(recipe), recipe.title || recipe.effect);
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      const name = `${basenameForFile(recipe)}.ttfx`;
      downloadBlob(new Blob([data], { type: 'application/octet-stream' }), name);
      setStatus(`downloaded ${name} (${data.length} bytes)`);
    } catch (err) {
      setEngineError('could not export .ttfx: ' + (err && err.message ? err.message : String(err)));
      setStatus('export failed');
    } finally {
      btn.disabled = false;
    }
  });

  els['embed-dl-html'].addEventListener('click', async () => {
    const btn = els['embed-dl-html'];
    btn.disabled = true;
    setStatus('rendering standalone .html player…');
    try {
      const eng = await ensureEngine();
      const html = await eng.exportHtml(recipeToRequest(recipe), recipe.title || recipe.effect);
      const name = `${basenameForFile(recipe)}.html`;
      downloadText(String(html), name, 'text/html;charset=utf-8');
      setStatus(`downloaded ${name} (${String(html).length} chars)`);
    } catch (err) {
      setEngineError('could not export .html: ' + (err && err.message ? err.message : String(err)));
      setStatus('export failed');
    } finally {
      btn.disabled = false;
    }
  });

  try {
    setStatus('loading wasm engine…');
    const eng = await ensureEngine();
    setStatus('rendering frames…');
    const result = await eng.renderAll(recipeToRequest(recipe));
    frames = result && Array.isArray(result.frames) ? result.frames : [];
    if (!frames.length) throw new Error('engine returned no frames');
    els['embed-semantic'].textContent = finalPlainText(frames);
    term.classList.remove('term-poster');
    els['embed-play'].disabled = false;
    els['embed-restart'].disabled = false;
    const motionOk = !reduced.matches();
    const autoplay = motionOk && autoplayParam;
    player.setFrames(frames, {
      fps: recipe.fps,
      speed: initialSpeed,
      loop: loopParam,
      startAt: motionOk ? 'first' : 'last',
      autoplay,
    });
    if (frames.length === 1) {
      setStatus('1 frame · still');
    } else if (!motionOk) {
      setStatus(`final frame of ${frames.length} — press play to animate`);
    } else if (!autoplay) {
      setStatus(`ready · ${frames.length} frames — press play`);
    }
    if (!visible) player.setVisible(false);
  } catch (err) {
    setEngineError('engine unavailable: ' + (err && err.message ? err.message : String(err)));
    setStatus('engine unavailable — showing source text poster');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) player.setVisible(false);
    else player.setVisible(visible);
  });

  window.addEventListener('pagehide', () => player.destroy());
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
  else main();
}
