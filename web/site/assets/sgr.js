// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// XSS-safe ANSI SGR-only frame parser for the ttfx web player.
//
// Only the SGR subset emitted by ttfx is honoured. OSC, DCS, APC, PM, other
// CSI sequences, C0/C1 controls (except newline and tab) and malformed escapes
// are stripped. Output runs contain plain text plus an internal style object;
// callers render them with DOM text nodes and CSSOM properties only.

export const DEFAULT_FG = '#e3e1dd';
export const DEFAULT_BG = '#090909';

export const PALETTE = Object.freeze([
  '#000000', '#800000', '#008000', '#808000', '#000080', '#800080', '#008080', '#c0c0c0',
  '#808080', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff',
]);

function clampByte(v) {
  let n = Number(v);
  if (!Number.isFinite(n)) return 0;
  n = Math.round(n);
  if (n < 0) return 0;
  if (n > 255) return 255;
  return n;
}

export function xterm256(n) {
  n = Number(n);
  if (!Number.isFinite(n)) n = 0;
  n = Math.floor(n);
  if (n < 0) n = 0;
  if (n > 255) n = 255;
  if (n < 16) return PALETTE[n];
  if (n < 232) {
    const v = n - 16;
    const r = Math.floor(v / 36);
    const g = Math.floor((v % 36) / 6);
    const b = v % 6;
    const cr = r === 0 ? 0 : 55 + r * 40;
    const cg = g === 0 ? 0 : 55 + g * 40;
    const cb = b === 0 ? 0 : 55 + b * 40;
    return 'rgb(' + cr + ',' + cg + ',' + cb + ')';
  }
  const gray = 8 + (n - 232) * 10;
  return 'rgb(' + gray + ',' + gray + ',' + gray + ')';
}

export function newState() {
  return { fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false };
}

export function resetState(st) {
  st.fg = null;
  st.bg = null;
  st.bold = false;
  st.dim = false;
  st.italic = false;
  st.underline = false;
  st.inverse = false;
}

function validChannel(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

/** Apply one SGR parameter string (the part before `m`) to state `st`. */
export function applySgr(st, params) {
  const parts = params.length ? params.split(';') : [''];
  const nums = [];
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k];
    if (p === '') nums.push(0);
    else if (/^[0-9]+$/.test(p)) nums.push(parseInt(p, 10));
    else nums.push(NaN);
  }
  let i = 0;
  while (i < nums.length) {
    const v = nums[i];
    if (v !== v) { i++; continue; }
    if (v === 0) {
      resetState(st);
    } else if (v === 1) {
      st.bold = true;
    } else if (v === 2) {
      st.dim = true;
    } else if (v === 3) {
      st.italic = true;
    } else if (v === 4) {
      st.underline = true;
    } else if (v === 7) {
      st.inverse = true;
    } else if (v === 22) {
      st.bold = false;
      st.dim = false;
    } else if (v === 23) {
      st.italic = false;
    } else if (v === 24) {
      st.underline = false;
    } else if (v === 27) {
      st.inverse = false;
    } else if (v >= 30 && v <= 37) {
      st.fg = PALETTE[v - 30];
    } else if (v === 38) {
      if (nums[i + 1] === 5 && validChannel(nums[i + 2])) {
        st.fg = xterm256(nums[i + 2]);
        i += 2;
      } else if (nums[i + 1] === 2 && validChannel(nums[i + 2]) && validChannel(nums[i + 3]) && validChannel(nums[i + 4])) {
        st.fg = 'rgb(' + clampByte(nums[i + 2]) + ',' + clampByte(nums[i + 3]) + ',' + clampByte(nums[i + 4]) + ')';
        i += 4;
      }
    } else if (v === 39) {
      st.fg = null;
    } else if (v >= 40 && v <= 47) {
      st.bg = PALETTE[v - 40];
    } else if (v === 48) {
      if (nums[i + 1] === 5 && validChannel(nums[i + 2])) {
        st.bg = xterm256(nums[i + 2]);
        i += 2;
      } else if (nums[i + 1] === 2 && validChannel(nums[i + 2]) && validChannel(nums[i + 3]) && validChannel(nums[i + 4])) {
        st.bg = 'rgb(' + clampByte(nums[i + 2]) + ',' + clampByte(nums[i + 3]) + ',' + clampByte(nums[i + 4]) + ')';
        i += 4;
      }
    } else if (v === 49) {
      st.bg = null;
    } else if (v >= 90 && v <= 97) {
      st.fg = PALETTE[8 + (v - 90)];
    } else if (v >= 100 && v <= 107) {
      st.bg = PALETTE[8 + (v - 100)];
    }
    i++;
  }
}

function styleFor(st, defaultFg, defaultBg) {
  let fg = st.fg;
  let bg = st.bg;
  if (st.inverse) {
    const nf = bg === null ? defaultBg : bg;
    const nb = fg === null ? defaultFg : fg;
    fg = nf;
    bg = nb;
  }
  return {
    fg,
    bg,
    bold: st.bold,
    dim: st.dim,
    italic: st.italic,
    underline: st.underline,
  };
}

function sameStyle(a, b) {
  return a.fg === b.fg && a.bg === b.bg && a.bold === b.bold && a.dim === b.dim &&
    a.italic === b.italic && a.underline === b.underline;
}

/**
 * Parse one ANSI frame into styled text runs.
 * Returns [{ t: string, st: { fg, bg, bold, dim, italic, underline } }].
 */
export function parseAnsi(src, opts = {}) {
  const defaultFg = opts.defaultFg || DEFAULT_FG;
  const defaultBg = opts.defaultBg || DEFAULT_BG;
  const text = String(src == null ? '' : src);
  const runs = [];
  const st = newState();
  let cur = '';
  let curStyle = styleFor(st, defaultFg, defaultBg);
  const n = text.length;

  function flush() {
    if (!cur.length) return;
    if (runs.length && sameStyle(runs[runs.length - 1].st, curStyle)) {
      runs[runs.length - 1].t += cur;
    } else {
      runs.push({ t: cur, st: curStyle });
    }
    cur = '';
  }

  function consumeCsi(start, paramStart) {
    // Returns the index after a CSI sequence starting at `start` whose parameter
    // bytes begin at `paramStart`; applies SGR when the final byte is `m`.
    let j = paramStart;
    while (j < n) {
      const c = text.charCodeAt(j);
      if (c >= 0x40 && c <= 0x7e) break;
      if (c < 0x20 || c > 0x3f) break;
      j++;
    }
    if (j < n && text.charCodeAt(j) >= 0x40 && text.charCodeAt(j) <= 0x7e) {
      const params = text.slice(paramStart, j);
      if (text.charAt(j) === 'm' && /^[0-9;]*$/.test(params)) {
        flush();
        applySgr(st, params);
        curStyle = styleFor(st, defaultFg, defaultBg);
      }
      return j + 1;
    }
    return j >= n ? n : j;
  }

  function consumeString(start) {
    // OSC/DCS/SOS/PM/APC: consume until BEL or ST (ESC \ or C1 0x9c).
    let k = start;
    while (k < n) {
      const ck = text.charCodeAt(k);
      if (ck === 7 || ck === 0x9c) return k + 1;
      if (ck === 27) {
        if (k + 1 < n && text.charCodeAt(k + 1) === 92) return k + 2;
        return k;
      }
      k++;
    }
    return n;
  }

  let i = 0;
  while (i < n) {
    const code = text.charCodeAt(i);
    if (code === 0x9b) {
      // C1 CSI.
      i = consumeCsi(i, i + 1);
      continue;
    }
    if (code === 0x9d || code === 0x90 || code === 0x98 || code === 0x9e || code === 0x9f) {
      // C1 OSC / DCS / SOS / PM / APC.
      i = consumeString(i + 1);
      continue;
    }
    if (code === 27) {
      if (i + 1 >= n) { i = n; break; }
      const next = text.charCodeAt(i + 1);
      if (next === 91) {
        // CSI: params 0x30-0x3F, intermediates 0x20-0x2F, final 0x40-0x7E.
        i = consumeCsi(i, i + 2);
      } else if (next === 93) {
        // OSC: consume until BEL or ST (ESC \).
        i = consumeString(i + 2);
      } else if (next === 80 || next === 88 || next === 94 || next === 95) {
        // DCS (P), SOS (X), PM (^), APC (_): consume until ST or BEL.
        i = consumeString(i + 2);
      } else if (next >= 0x20 && next <= 0x2f) {
        // Charset designation / intermediate escape: ESC + intermediates + final.
        let k = i + 2;
        while (k < n && text.charCodeAt(k) >= 0x20 && text.charCodeAt(k) <= 0x2f) k++;
        if (k < n) k++;
        i = Math.min(n, k);
      } else {
        // Single-character escape sequence.
        i = Math.min(n, i + 2);
      }
      continue;
    }
    if (code === 10 || code === 9 || (code >= 32 && code !== 127 && !(code >= 0x80 && code <= 0x9f))) {
      cur += text.charAt(i);
      i++;
      continue;
    }
    // Drop C0 (CR, BS, BEL, ...), DEL and C1 controls.
    i++;
  }
  flush();
  return runs;
}

/** Plain text of one frame with every escape/control sequence removed. */
export function plainTextFromAnsi(src, opts = {}) {
  const runs = parseAnsi(src, opts);
  let out = '';
  for (let i = 0; i < runs.length; i++) out += runs[i].t;
  return out;
}

/** Plain text of a frame list (final frame by default). */
export function finalPlainText(frames, opts = {}) {
  if (!Array.isArray(frames) || frames.length === 0) return '';
  return plainTextFromAnsi(frames[frames.length - 1], opts).replace(/[ \t]+$/gm, '').replace(/\n+$/g, '');
}
