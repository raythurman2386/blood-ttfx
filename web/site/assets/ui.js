// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Small shared DOM/UI helpers (no framework, no innerHTML, no network beyond same-origin JSON).

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function setText(node, text) {
  if (node) node.textContent = String(text == null ? '' : text);
}

const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const BIDI_RE = /[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

/** Strip control and bidi-override characters from untrusted labels before display. */
export function cleanLabel(value, max = 160) {
  let s = String(value == null ? '' : value).replace(CONTROL_RE, ' ').replace(BIDI_RE, '').replace(/\s+/g, ' ').trim();
  if (s.length > max) {
    const cps = Array.from(s);
    s = cps.length > max ? cps.slice(0, max).join('').trimEnd() : s;
  }
  return s;
}

export function debounce(fn, ms) {
  let timer = 0;
  let lastArgs = null;
  const wrapped = (...args) => {
    lastArgs = args;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      fn(...lastArgs);
    }, ms);
  };
  wrapped.cancel = () => { clearTimeout(timer); timer = 0; };
  wrapped.flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = 0;
    if (lastArgs) fn(...lastArgs);
  };
  return wrapped;
}

export async function copyText(text, statusEl, okMessage = 'copied to clipboard') {
  const value = String(text == null ? '' : text);
  let ok = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(value);
      ok = true;
    }
  } catch {
    ok = false;
  }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.className = 'clip-fallback';
      document.body.appendChild(ta);
      ta.select();
      ok = document.execCommand('copy');
      ta.remove();
    } catch {
      ok = false;
    }
  }
  if (statusEl) {
    statusEl.textContent = ok ? okMessage : 'could not copy automatically — select the text and copy manually';
  }
  return ok;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadText(text, filename, mime = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function watchReducedMotion(onChange) {
  let mq = null;
  try {
    mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  } catch {
    mq = null;
  }
  const get = () => !!(mq && mq.matches);
  if (mq) {
    const handler = (ev) => { if (typeof onChange === 'function') onChange(ev.matches); };
    if (typeof mq.addEventListener === 'function') mq.addEventListener('change', handler);
    else if (typeof mq.addListener === 'function') mq.addListener(handler);
  }
  return { matches: get };
}

export function randomU64String() {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 8; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let n = 0n;
  for (let i = 0; i < 8; i++) n = (n << 8n) | BigInt(bytes[i]);
  return n.toString(10);
}

export async function loadJson(url) {
  let res;
  try {
    res = await fetch(url, { credentials: 'same-origin' });
  } catch (err) {
    throw new Error(`could not load ${url} (${err && err.message ? err.message : 'network error'})`);
  }
  if (!res.ok) throw new Error(`could not load ${url} (http ${res.status})`);
  try {
    return await res.json();
  } catch {
    throw new Error(`${url} is not valid JSON`);
  }
}

export function formatInt(n) {
  return Number(n).toLocaleString('en-US');
}

export function basenameForFile(recipe) {
  const safe = String((recipe && recipe.effect) || 'ttfx').replace(/[^a-z0-9_-]+/gi, '-').toLowerCase() || 'ttfx';
  const seed = String((recipe && recipe.seed) || '0').replace(/[^0-9]/g, '') || '0';
  return `${safe}-${seed}`;
}

export function announce(statusEl, message) {
  if (!statusEl) return;
  // Re-setting the same text is not announced by most screen readers; nudge with a trailing space.
  statusEl.textContent = '';
  setTimeout(() => { statusEl.textContent = message; }, 30);
}

export function isEditableTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = String(target.tagName).toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a' || tag === 'summary') return true;
  if (target.isContentEditable) return true;
  return false;
}
