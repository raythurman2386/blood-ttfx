// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// DOM terminal frame renderer + rAF player used by play/embed/effect/index pages.
// Frames are untrusted ANSI data: parsed to plain runs, rendered as text nodes with
// CSSOM style properties only. Never uses innerHTML.

import { parseAnsi, DEFAULT_FG, DEFAULT_BG } from './sgr.js';
import { isEditableTarget } from './ui.js';

function styleKey(st) {
  return (st.fg || '') + '|' + (st.bg || '') + '|' + (st.bold ? '1' : '0') + (st.dim ? '1' : '0') +
    (st.italic ? '1' : '0') + (st.underline ? '1' : '0');
}

function applyStyle(span, item, st) {
  const key = styleKey(st);
  if (item.key === key) return;
  item.key = key;
  span.style.color = st.fg || '';
  span.style.backgroundColor = st.bg || '';
  span.style.fontWeight = st.bold ? '700' : '';
  span.style.opacity = st.dim ? '0.62' : '';
  span.style.fontStyle = st.italic ? 'italic' : '';
  span.style.textDecoration = st.underline ? 'underline' : '';
}

/** Pooled span renderer: reuses DOM nodes across frames for 60 fps playback. */
export class FrameRenderer {
  constructor(preEl, opts = {}) {
    this.pre = preEl;
    this.defaultFg = opts.defaultFg || DEFAULT_FG;
    this.defaultBg = opts.defaultBg || DEFAULT_BG;
    this.frames = [];
    this.cache = new Map();
    this.cacheLimit = opts.cacheLimit || 120;
    this.pool = [];
  }

  setFrames(frames) {
    this.frames = Array.isArray(frames) ? frames : [];
    this.cache.clear();
    this.pool = [];
    if (this.pre) this.pre.textContent = '';
  }

  clear() {
    this.frames = [];
    this.cache.clear();
    if (this.pre) this.pre.textContent = '';
    this.pool = [];
  }

  render(index) {
    const frame = this.frames[index] || '';
    let runs = this.cache.get(index);
    if (!runs) {
      runs = parseAnsi(frame, { defaultFg: this.defaultFg, defaultBg: this.defaultBg });
      this.cache.set(index, runs);
      if (this.cache.size > this.cacheLimit) {
        const first = this.cache.keys().next().value;
        this.cache.delete(first);
      }
    }
    const pre = this.pre;
    if (!pre) return;
    let i = 0;
    for (; i < runs.length; i++) {
      const run = runs[i];
      let item = this.pool[i];
      if (!item) {
        const span = document.createElement('span');
        const node = document.createTextNode('');
        span.appendChild(node);
        pre.appendChild(span);
        item = { span, node, key: '', text: '', hidden: false };
        this.pool[i] = item;
      }
      if (item.hidden) {
        item.span.hidden = false;
        item.hidden = false;
      }
      if (item.text !== run.t) {
        item.node.nodeValue = run.t;
        item.text = run.t;
      }
      applyStyle(item.span, item, run.st);
    }
    for (let j = i; j < this.pool.length; j++) {
      const item = this.pool[j];
      if (!item.hidden) {
        item.span.hidden = true;
        item.hidden = true;
      }
    }
  }
}

/**
 * Playback controller.
 * opts: { pre, fps, loop, speed, onFrame(index,total), onState(state), onStatus(msg) }
 * states: 'empty' | 'playing' | 'paused' | 'done' | 'still'
 */
export class Player {
  constructor(opts = {}) {
    this.renderer = new FrameRenderer(opts.pre, opts);
    this.frames = [];
    this.total = 0;
    this.index = 0;
    this.fps = Number.isFinite(opts.fps) && opts.fps > 0 ? opts.fps : 60;
    this.speed = Number.isFinite(opts.speed) && opts.speed > 0 ? opts.speed : 1;
    this.loop = !!opts.loop;
    this.playing = false;
    this.state = 'empty';
    this.raf = 0;
    this.lastTs = 0;
    this.acc = 0;
    this.visible = opts.visible !== false;
    this.destroyed = false;
    this.onFrame = typeof opts.onFrame === 'function' ? opts.onFrame : null;
    this.onState = typeof opts.onState === 'function' ? opts.onState : null;
    this.onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : null;
    this._onVisibility = () => { this._syncRun(); };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibility);
    }
  }

  setStatus(msg) {
    this.state = msg;
  }

  _stateName() {
    if (this.total <= 0) return 'empty';
    if (this.playing) return 'playing';
    if (this.state === 'done') return 'done';
    if (this.total === 1) return 'still';
    if (this.state === 'still') return 'still';
    return 'paused';
  }

  _emitState() {
    if (this.onState) this.onState(this._stateName(), this);
  }

  _emitFrame() {
    if (this.onFrame) this.onFrame(this.index, this.total);
  }

  _render() {
    if (this.total > 0) this.renderer.render(this.index);
    this._emitFrame();
  }

  /** Replace frames and (re)start according to opts: { fps, startAt: 'first'|'last', autoplay, loop, speed }. */
  setFrames(frames, opts = {}) {
    this.pauseInternal();
    this.frames = Array.isArray(frames) ? frames : [];
    this.total = this.frames.length;
    this.renderer.setFrames(this.frames);
    if (Number.isFinite(opts.fps) && opts.fps > 0) this.fps = Math.min(60, Math.max(1, opts.fps));
    if (Number.isFinite(opts.speed) && opts.speed > 0) this.speed = opts.speed;
    if (typeof opts.loop === 'boolean') this.loop = opts.loop;
    this.index = opts.startAt === 'last' && this.total > 0 ? this.total - 1 : 0;
    this.state = 'paused';
    this._render();
    if (this.total > 0 && opts.autoplay && this.total > 1) {
      this.play();
    } else {
      if (this.total === 1) this.state = 'still';
      if (this.total === 0) this.state = 'empty';
      this._emitState();
    }
    return this.total;
  }

  /** Clear the terminal (e.g. before a new render starts). */
  clear() {
    this.pauseInternal();
    this.frames = [];
    this.total = 0;
    this.index = 0;
    this.state = 'empty';
    this.renderer.clear();
    this._emitState();
  }

  pauseInternal() {
    this.playing = false;
    this.lastTs = 0;
    this.acc = 0;
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  canRun() {
    return !this.destroyed && this.playing && this.visible && !document.hidden;
  }

  _syncRun() {
    if (this.canRun()) {
      if (!this.raf) {
        this.lastTs = 0;
        this.acc = 0;
        this.raf = requestAnimationFrame((ts) => this._tick(ts));
      }
    } else if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  play() {
    if (this.total <= 1) {
      this.playing = false;
      this.state = this.total === 1 ? 'still' : 'empty';
      this._emitState();
      return;
    }
    if (this.state === 'done' || this.index >= this.total - 1) {
      this.index = 0;
      this._render();
    }
    this.playing = true;
    this.state = 'playing';
    this._emitState();
    if (this.onStatus) this.onStatus('playing');
    this._syncRun();
  }

  pause() {
    if (!this.playing) return;
    this.pauseInternal();
    this.state = 'paused';
    this._emitState();
    if (this.onStatus) this.onStatus(`paused at frame ${this.index + 1} of ${this.total}`);
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  restart() {
    if (this.total <= 0) return;
    this.pauseInternal();
    this.index = 0;
    this.state = 'paused';
    this._render();
    if (this.total > 1) {
      this.play();
    } else {
      this.state = 'still';
      this._emitState();
    }
  }

  seek(index, opts = {}) {
    if (this.total <= 0) return;
    let next = Number.isFinite(index) ? Math.round(index) : 0;
    if (next < 0) next = 0;
    if (next > this.total - 1) next = this.total - 1;
    if (opts.pause !== false && this.playing) this.pauseInternal();
    if (opts.pause !== false) this.state = this.total === 1 ? 'still' : 'paused';
    this.index = next;
    this._render();
    if (opts.pause !== false) this._emitState();
  }

  showFinal() {
    if (this.total <= 0) return;
    this.pauseInternal();
    this.index = this.total - 1;
    this.state = this.total === 1 ? 'still' : 'paused';
    this._render();
    this._emitState();
  }

  setSpeed(speed) {
    const s = Number(speed);
    if (Number.isFinite(s) && s > 0) {
      this.speed = Math.min(8, Math.max(0.1, s));
      this.lastTs = 0;
      this.acc = 0;
    }
  }

  setLoop(loop) {
    this.loop = !!loop;
  }

  setVisible(visible) {
    this.visible = !!visible;
    this._syncRun();
  }

  _tick(ts) {
    this.raf = 0;
    if (!this.canRun()) return;
    if (this.lastTs === 0) {
      this.lastTs = ts;
      this.raf = requestAnimationFrame((t) => this._tick(t));
      return;
    }
    const elapsed = Math.max(0, ts - this.lastTs);
    this.lastTs = ts;
    const stepMs = 1000 / (this.fps * this.speed);
    this.acc += elapsed;
    let steps = Math.floor(this.acc / stepMs);
    if (steps > 4) {
      // Cap catch-up after stalls/background throttling so we never burst frames.
      steps = 4;
      this.acc = 0;
    } else {
      this.acc -= steps * stepMs;
    }
    if (steps > 0) {
      let next = this.index + steps;
      if (next >= this.total - 1) {
        if (this.loop) {
          next = next % this.total;
        } else {
          next = this.total - 1;
          this.index = next;
          this.renderer.render(this.index);
          this._emitFrame();
          this.playing = false;
          this.state = 'done';
          this._emitState();
          if (this.onStatus) this.onStatus(`played to the end — ${this.total} frames`);
          return;
        }
      }
      this.index = next;
      this.renderer.render(this.index);
      this._emitFrame();
    }
    if (this.canRun()) {
      this.raf = requestAnimationFrame((t) => this._tick(t));
    }
  }

  destroy() {
    this.destroyed = true;
    this.pauseInternal();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibility);
    }
  }
}

/** Wire Space/K, R, F, arrows, Home/End with focus/form-control guards. Returns an unbind function. */
export function bindPlayerShortcuts(player, opts = {}) {
  const root = opts.root || document;
  const targetDoc = root.ownerDocument || document;
  const onKey = (ev) => {
    if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const target = ev.target;
    if (isEditableTarget(target)) return;
    if (opts.scope && target && target !== root && target !== targetDoc.body && target !== targetDoc.documentElement && !opts.scope.contains(target)) return;
    const key = ev.key;
    if (key === ' ' || key === 'Spacebar' || key === 'k' || key === 'K') {
      ev.preventDefault();
      player.toggle();
    } else if (key === 'r' || key === 'R') {
      ev.preventDefault();
      player.restart();
    } else if ((key === 'f' || key === 'F') && typeof opts.fullscreen === 'function') {
      ev.preventDefault();
      opts.fullscreen();
    } else if (key === 'ArrowRight' || key === 'ArrowLeft' || key === 'Home' || key === 'End') {
      // Let a focused, overflowing terminal region scroll natively with arrow/Home/End keys.
      const region = target && target.closest ? target.closest('.screen') : null;
      if (region && (region.scrollWidth > region.clientWidth + 1 || region.scrollHeight > region.clientHeight + 1)) return;
      ev.preventDefault();
      if (key === 'ArrowRight') player.seek(player.index + 1);
      else if (key === 'ArrowLeft') player.seek(player.index - 1);
      else if (key === 'Home') player.seek(0);
      else player.seek(player.total - 1);
    }
  };
  root.addEventListener('keydown', onKey);
  return () => root.removeEventListener('keydown', onKey);
}

export async function toggleFullscreen(element) {
  if (!element) return;
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (typeof element.requestFullscreen === 'function') {
      await element.requestFullscreen();
    }
  } catch {
    // Fullscreen can be blocked by embedding policies; fail quietly.
  }
}

/** Remember whether an element is on screen; calls back with boolean. */
export function observeVisibility(element, callback, opts = {}) {
  if (typeof IntersectionObserver !== 'function') {
    callback(true);
    return () => {};
  }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) callback(!!entry.isIntersecting);
  }, { rootMargin: opts.rootMargin || '80px 0px', threshold: opts.threshold || 0.01 });
  io.observe(element);
  return () => io.disconnect();
}
