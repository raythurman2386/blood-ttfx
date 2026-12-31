// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Effect detail page generated from data/effects.json: flags, default run,
// presets, and an explicit on-demand wasm sample (never autoplays on load).

import { normalizeRecipe, encodeRecipe, recipeToRequest, cliCommand } from './recipe.js';
import { finalPlainText } from './sgr.js';
import { Player, bindPlayerShortcuts, observeVisibility } from './player.js';
import { loadEngine } from './engine.js';
import { $, cleanLabel, loadJson, watchReducedMotion, copyText } from './ui.js';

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

function recipeFromDefault(fx, overrides = {}) {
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
    anchor_canvas: d.anchor_canvas ?? (d.art ? 'c' : 'sw'),
    anchor_text: d.anchor_text ?? (d.art ? 'c' : 'sw'),
    options: Array.isArray(d.options) ? d.options.slice() : [],
    art: d.art,
    ...overrides,
  });
}

function recipeFromPreset(fx, preset) {
  const d = fx.default || {};
  return normalizeRecipe({
    v: 1,
    effect: fx.id,
    title: preset.name || '',
    text: preset.text || '',
    seed: String(preset.seed ?? d.seed ?? 42),
    fps: preset.fps ?? d.fps ?? 60,
    cols: preset.cols ?? d.cols ?? 80,
    rows: preset.rows ?? d.rows ?? 24,
    max_frames: preset.max_frames ?? d.max_frames ?? 3000,
    anchor_canvas: preset.anchor_canvas ?? (preset.art || d.art ? 'c' : 'sw'),
    anchor_text: preset.anchor_text ?? (preset.art || d.art ? 'c' : 'sw'),
    options: Array.isArray(preset.options) ? preset.options.slice() : [],
    art: preset.art || d.art,
  });
}

async function main() {
  const params = new URLSearchParams(location.search);
  const requested = (params.get('id') || '').trim().toLowerCase();
  const alertEl = $('#effect-alert');
  const showAlert = (msg) => {
    if (!alertEl) return;
    alertEl.hidden = !msg;
    alertEl.textContent = msg || '';
  };

  let data;
  try {
    data = await loadJson('data/effects.json');
  } catch (err) {
    showAlert('could not load the effect manifest: ' + (err && err.message ? err.message : String(err)));
    $('#effect-blurb').textContent = 'effect data unavailable';
    return;
  }
  const effects = Array.isArray(data && data.effects) ? data.effects : [];
  const byId = new Map(effects.map((fx) => [fx.id, fx]));
  let fx = requested ? byId.get(requested) : null;
  if (requested && !fx) {
    showAlert(`unknown effect "${cleanLabel(requested, 40)}" — showing highlight instead.`);
  }
  if (!fx) fx = byId.get('highlight') || effects[0];
  if (!fx) {
    showAlert('the effect manifest is empty.');
    return;
  }

  const id = fx.id;
  const blurb = cleanLabel(fx.blurb || '', 200);
  document.title = `${id} — ttfx effect`;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', `${id}: ${blurb} — ttfx terminal text effect flags, presets and live wasm sample.`);
  $('#effect-title').textContent = id;
  $('#effect-crumb').textContent = id;
  $('#effect-origin').textContent = fx.origin === 'original' ? 'original · blood-ttfx' : 'ttfx parity port';
  $('#effect-blurb').textContent = blurb;

  const tagsEl = $('#effect-tags');
  tagsEl.textContent = '';
  for (const tag of Array.isArray(fx.tags) ? fx.tags : []) {
    tagsEl.appendChild(el('span', { className: 'pill', text: cleanLabel(tag, 24) }));
  }

  const defaultRecipe = recipeFromDefault(fx);

  // Open-in-playground default link (upgraded to a fragment recipe link).
  const openLink = $('#open-playground');
  openLink.href = `play.html?effect=${encodeURIComponent(id)}`;
  encodeRecipe(defaultRecipe).then((frag) => { openLink.href = 'play.html' + frag; }).catch(() => {});

  $('#copy-effect-cli').addEventListener('click', async () => {
    await copyText(cliCommand(defaultRecipe), $('#effect-copy-status'), 'default CLI command copied to clipboard');
  });

  // Flags table. Hints may contain "|" option lists; insert <wbr> after each
  // pipe so long hints wrap at clean boundaries inside the side column.
  function hintCell(raw) {
    const td = el('td', { attrs: { 'data-label': 'hint' } });
    const parts = cleanLabel(raw, 200).split('|');
    parts.forEach((part, i) => {
      td.appendChild(document.createTextNode(part + (i < parts.length - 1 ? '|' : '')));
      if (i < parts.length - 1) td.appendChild(document.createElement('wbr'));
    });
    return td;
  }
  const flagsBody = $('#flags-body');
  const flags = Array.isArray(fx.flags) ? fx.flags : [];
  if (!flags.length) {
    const tr = el('tr');
    tr.appendChild(el('td', { text: 'no effect-specific flags — the effect runs with global flags only.', attrs: { colspan: '3' } }));
    flagsBody.appendChild(tr);
  } else {
    for (const f of flags) {
      const tr = el('tr');
      const tdFlag = el('td', { attrs: { 'data-label': 'flag' } });
      tdFlag.appendChild(el('code', { text: cleanLabel(f.flag || '', 80) }));
      tr.appendChild(tdFlag);
      tr.appendChild(el('td', { text: cleanLabel(f.value || '', 60), attrs: { 'data-label': 'value' } }));
      tr.appendChild(hintCell(f.hint || ''));
      flagsBody.appendChild(tr);
    }
  }

  // Default run table.
  const defaultBody = $('#default-body');
  const d = fx.default || {};
  const defaultRows = [
    ['effect', id],
    ['seed', defaultRecipe.seed],
    ['canvas', `${defaultRecipe.cols} × ${defaultRecipe.rows}`],
    ['fps', String(defaultRecipe.fps)],
    ['max frames', String(defaultRecipe.max_frames)],
    ['options', (defaultRecipe.options.length ? defaultRecipe.options : ['(none)']).join(' ')],
  ];
  for (const [k, v] of defaultRows) {
    const tr = el('tr');
    tr.appendChild(el('th', { text: k, attrs: { scope: 'row' } }));
    const td = el('td');
    if (k === 'options') td.appendChild(el('code', { text: v }));
    else td.textContent = v;
    tr.appendChild(td);
    defaultBody.appendChild(tr);
  }
  void d;

  // Sample player (lazy: renders only on explicit play/final/preset click).
  const reduced = watchReducedMotion((matches) => {
    if (matches && player && player.playing) {
      player.pause();
      player.showFinal();
      setStatus(`reduced motion enabled — final frame of ${player.total}`);
    }
  });

  const term = $('#sample-term');
  const screen = $('#sample-screen');
  const playBtn = $('#sample-play');
  const finalBtn = $('#sample-final');
  const restartBtn = $('#sample-restart');
  const frameEl = $('#sample-frame');
  const statusEl = $('#sample-status');
  const errorEl = $('#sample-error');
  const promptEl = $('#sample-prompt');
  const metaEl = $('#sample-meta');
  const semanticEl = $('#sample-semantic');

  let sampleRecipe = defaultRecipe;
  let renderedKey = '';
  let loading = false;
  let engine = null;
  let activePresetIndex = -1;

  const player = new Player({
    pre: term,
    fps: defaultRecipe.fps,
    onFrame(index, total) {
      frameEl.textContent = total > 0 ? `frame ${index + 1} / ${total}` : 'source';
    },
    onState(stateName) {
      const total = player.total;
      const playing = stateName === 'playing';
      const hasFrames = total > 0 && renderedKey === recipeKey(sampleRecipe);
      const single = hasFrames && total === 1;
      playBtn.disabled = total === 0 || single;
      playBtn.textContent = playing ? 'pause' : (single ? 'still' : (hasFrames ? 'play' : 'play sample'));
      playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      restartBtn.disabled = total <= 1;
      if (stateName === 'playing') setStatus(`playing · ${total} frames`);
      else if (stateName === 'done') setStatus(`played to the end · ${total} frames — press play to replay`);
      else if (stateName === 'paused') setStatus(`paused at frame ${player.index + 1} / ${total}`);
      else if (stateName === 'still') setStatus('1 frame · still');
      else if (stateName === 'empty') setStatus('source preview · press play sample to render');
    },
  });

  bindPlayerShortcuts(player, { root: screen, scope: screen });
  observeVisibility(screen, (isVisible) => player.setVisible(isVisible));

  function recipeKey(recipe) {
    return JSON.stringify(recipe);
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function finalStatus(total) {
    return total === 1 ? '1 frame · still' : `final frame of ${total} — press play to animate`;
  }

  function setSampleError(msg) {
    errorEl.hidden = !msg;
    errorEl.textContent = msg || '';
  }

  function paintRecipeMeta(recipe) {
    term.style.setProperty('--cols', String(recipe.cols));
    term.style.setProperty('--rows', String(recipe.rows));
    promptEl.textContent = '';
    const b = document.createElement('b');
    b.textContent = '$';
    promptEl.appendChild(b);
    promptEl.appendChild(document.createTextNode(` ttfx ${recipe.effect} --seed ${recipe.seed}`));
    metaEl.textContent = `${recipe.cols} × ${recipe.rows} · ${recipe.fps} fps · ${recipe.options.length} option tokens`;
  }

  function showSource(recipe) {
    player.clear();
    term.classList.add('term-poster');
    term.textContent = recipe.text;
    frameEl.textContent = 'source';
    semanticEl.textContent = recipe.text;
    playBtn.textContent = 'play sample';
    playBtn.setAttribute('aria-pressed', 'false');
    restartBtn.disabled = true;
  }

  function paintPresetCurrent(index) {
    activePresetIndex = index;
    for (const node of Array.from(document.querySelectorAll('#preset-list .preset'))) {
      if (Number(node.dataset.index) === index) node.setAttribute('aria-current', 'true');
      else node.removeAttribute('aria-current');
    }
  }

  function selectRecipe(recipe, presetIndex = -1) {
    sampleRecipe = recipe;
    paintRecipeMeta(recipe);
    paintPresetCurrent(presetIndex);
    showSource(recipe);
    playBtn.disabled = false;
    finalBtn.disabled = false;
    setSampleError('');
    if (renderedKey !== recipeKey(recipe)) {
      setStatus(presetIndex >= 0 ? 'preset loaded — press play sample to render' : 'source preview · press play sample to render');
    }
  }

  async function renderAndMaybePlay(recipe, opts = {}) {
    const key = recipeKey(recipe);
    if (renderedKey === key && player.total > 0) {
      if (opts.mode === 'final') player.showFinal();
      else player.play();
      return;
    }
    if (loading) return;
    loading = true;
    playBtn.disabled = true;
    finalBtn.disabled = true;
    restartBtn.disabled = true;
    setSampleError('');
    showSource(recipe);
    setStatus('loading wasm engine and rendering frames…');
    try {
      engine = engine || await loadEngine();
      const result = await engine.renderAll(recipeToRequest(recipe));
      const frames = result && Array.isArray(result.frames) ? result.frames : [];
      if (!frames.length) throw new Error('engine returned no frames');
      renderedKey = key;
      term.classList.remove('term-poster');
      semanticEl.textContent = finalPlainText(frames);
      playBtn.disabled = false;
      finalBtn.disabled = false;
      if (opts.mode === 'final') {
        player.setFrames(frames, { fps: recipe.fps, startAt: 'last', autoplay: false });
        player.showFinal();
        setStatus(finalStatus(frames.length));
        if (frames.length > 1) playBtn.textContent = 'play';
      } else {
        player.setFrames(frames, { fps: recipe.fps, startAt: 'first', autoplay: true });
        if (!player.playing) {
          if (frames.length === 1) {
            setStatus('1 frame · still');
          } else {
            player.showFinal();
            setStatus(finalStatus(frames.length));
          }
        }
      }
    } catch (err) {
      renderedKey = '';
      const msg = err && err.message ? err.message : String(err);
      setSampleError('engine unavailable: ' + msg);
      setStatus('rendering failed — showing source text');
      showSource(recipe);
      playBtn.disabled = false;
      finalBtn.disabled = false;
    } finally {
      loading = false;
    }
  }

  playBtn.addEventListener('click', async () => {
    const key = recipeKey(sampleRecipe);
    if (renderedKey === key && player.total > 0) {
      player.toggle();
      return;
    }
    await renderAndMaybePlay(sampleRecipe, { mode: 'play' });
  });
  finalBtn.addEventListener('click', async () => {
    const key = recipeKey(sampleRecipe);
    if (renderedKey === key && player.total > 0) {
      player.showFinal();
      setStatus(finalStatus(player.total));
      return;
    }
    await renderAndMaybePlay(sampleRecipe, { mode: 'final' });
  });
  restartBtn.addEventListener('click', () => {
    if (player.total > 0) player.restart();
  });

  // Presets.
  const presetList = $('#preset-list');
  presetList.textContent = '';
  const presets = Array.isArray(fx.presets) ? fx.presets : [];
  if (!presets.length) {
    const p = el('p', { className: 'notice', text: 'no presets for this effect — use the default run above in the playground.' });
    presetList.appendChild(p);
  }
  presets.forEach((preset, index) => {
    let recipe;
    try {
      recipe = recipeFromPreset(fx, preset);
    } catch (err) {
      const errBox = $('#preset-error');
      errBox.hidden = false;
      errBox.textContent = `preset “${cleanLabel(preset.name, 40)}” is invalid: ${err && err.message ? err.message : String(err)}`;
      return;
    }
    const card = el('article', { className: 'preset', attrs: { 'data-index': String(index) } });
    const head = el('div', { className: 'preset-head' });
    const titleWrap = el('div');
    titleWrap.appendChild(el('span', { className: 'preset-name', text: cleanLabel(preset.name, 48) }));
    titleWrap.appendChild(el('p', { className: 'preset-blurb', text: cleanLabel(preset.blurb || '', 140) }));
    head.appendChild(titleWrap);
    const meta = el('div', { className: 'tags' });
    meta.appendChild(el('span', { className: 'pill', text: `seed ${recipe.seed}` }));
    meta.appendChild(el('span', { className: 'pill', text: `${recipe.cols} × ${recipe.rows}` }));
    meta.appendChild(el('span', { className: 'pill', text: `${recipe.fps} fps` }));
    head.appendChild(meta);
    card.appendChild(head);

    const pre = el('pre', { attrs: { 'aria-label': `input text for preset ${cleanLabel(preset.name, 48)}` } });
    pre.textContent = recipe.text;
    card.appendChild(pre);

    const optsP = el('p', { className: 'preset-opts' });
    optsP.appendChild(document.createTextNode('options: '));
    optsP.appendChild(el('code', { text: recipe.options.length ? recipe.options.join(' ') : '(none)' }));
    card.appendChild(optsP);

    const actions = el('div', { className: 'preset-actions' });
    const playHere = el('button', {
      className: 'btn btn-sm btn-primary',
      text: 'play here',
      attrs: { type: 'button', 'aria-label': `play preset ${cleanLabel(preset.name, 48)} in the sample above` },
    });
    const openPlay = el('a', {
      className: 'btn btn-sm',
      text: 'open in playground',
      attrs: { href: `play.html?effect=${encodeURIComponent(id)}`, 'aria-label': `open preset ${cleanLabel(preset.name, 48)} in playground` },
    });
    const copyCli = el('button', {
      className: 'btn btn-sm btn-ghost',
      text: 'copy CLI',
      attrs: { type: 'button', 'aria-label': `copy CLI command for preset ${cleanLabel(preset.name, 48)}` },
    });
    actions.appendChild(playHere);
    actions.appendChild(openPlay);
    actions.appendChild(copyCli);
    card.appendChild(actions);

    playHere.addEventListener('click', async () => {
      selectRecipe(recipe, index);
      await renderAndMaybePlay(recipe, { mode: 'play' });
    });
    copyCli.addEventListener('click', async () => {
      await copyText(cliCommand(recipe), $('#effect-copy-status'), `CLI command for preset “${cleanLabel(preset.name, 48)}” copied`);
    });
    encodeRecipe(recipe).then((frag) => { openPlay.href = 'play.html' + frag; }).catch(() => {});

    presetList.appendChild(card);
  });

  // Initial sample: default run source preview.
  selectRecipe(defaultRecipe, -1);
  const presetNote = $('#presets-note');
  if (presetNote) presetNote.textContent = `${presets.length} curated preset${presets.length === 1 ? '' : 's'} from the manifest. play one in the sample above, copy its CLI command, or open it in the playground.`;

  window.addEventListener('pagehide', () => player.destroy());
  void reduced;
  void activePresetIndex;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', main);
  else main();
}
