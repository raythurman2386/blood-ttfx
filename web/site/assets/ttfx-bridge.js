// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Hand-written ESM adapter for the freestanding `ttfx_web.wasm` bridge.
// No dependencies; works in browsers (fetch) and Node (pass `wasmBytes`).

const ERR_CAP = 4096;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const isTrap = (err) =>
  err instanceof WebAssembly.RuntimeError || (err && err.name === 'RuntimeError');

// ---- request normalization / JSON serialization -----------------------------------------

function normU64(value, name, fallback) {
  if (value === undefined || value === null) value = fallback;
  let v;
  if (typeof value === 'bigint') {
    v = value;
  } else if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`${name} must be a non-negative integer`);
    }
    if (!Number.isSafeInteger(value)) {
      throw new Error(`${name} exceeds 2^53; pass a bigint or decimal string`);
    }
    v = BigInt(value);
  } else if (typeof value === 'string') {
    const s = value.trim();
    if (!/^[0-9]+$/.test(s)) {
      throw new Error(`${name} must be a non-negative decimal integer`);
    }
    v = BigInt(s);
  } else {
    throw new Error(`${name} must be a number, bigint, or decimal string`);
  }
  if (v < 0n || v > 0xffffffffffffffffn) throw new Error(`${name} is out of u64 range`);
  return v.toString();
}

function normInt(value, name, fallback) {
  if (value === undefined || value === null) return fallback;
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isSafeInteger(n)) throw new Error(`${name} must be an integer`);
  return n;
}

function normBool(value, fallback) {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const s = value.trim().toLowerCase();
    if (s === 'true' || s === '1' || s === 'yes' || s === 'on') return true;
    if (s === 'false' || s === '0' || s === 'no' || s === 'off' || s === '') return false;
  }
  return Boolean(value);
}

function normAnchor(value) {
  if (value === undefined || value === null) return 'sw';
  const s = String(value).trim().toLowerCase();
  return s || 'sw';
}

function serializeBannerRequest(text, options) {
  if (options !== undefined && options !== null && typeof options !== 'object') {
    throw new Error('banner options must be an object');
  }
  const opts = options || {};
  const bannerText = text === undefined || text === null ? '' : String(text);
  const style = opts.style === undefined || opts.style === null ? 'auto' : String(opts.style);
  const maxCols = normInt(opts.maxCols, 'maxCols', 76);
  const maxRows = normInt(opts.maxRows, 'maxRows', 12);
  return JSON.stringify({
    text: bannerText,
    style,
    max_cols: maxCols,
    max_rows: maxRows,
  });
}

function parseBannerResult(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('banner returned invalid JSON');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('banner returned a non-object result');
  }
  const fields = {
    ok: 'boolean',
    style: 'string',
    text: 'string',
    width: 'number',
    height: 'number',
    scaled: 'number',
    fallback: 'boolean',
    wrapped: 'boolean',
    message: 'string',
  };
  for (const [key, type] of Object.entries(fields)) {
    const value = parsed[key];
    const valid = type === 'number' ? Number.isFinite(value) : typeof value === type;
    if (!valid) throw new Error(`banner result has invalid field: ${key}`);
  }
  return {
    ok: parsed.ok,
    style: parsed.style,
    text: parsed.text,
    width: parsed.width,
    height: parsed.height,
    scaled: parsed.scaled,
    fallback: parsed.fallback,
    wrapped: parsed.wrapped,
    message: parsed.message,
  };
}

function serializeRequest(req) {
  if (!req || typeof req !== 'object') throw new Error('request must be an object');
  const effect = req.effect === undefined || req.effect === null ? '' : String(req.effect);
  const input = req.input === undefined || req.input === null ? '' : String(req.input);
  let options = [];
  if (req.options !== undefined && req.options !== null) {
    if (!Array.isArray(req.options)) throw new Error('options must be an array of strings');
    options = req.options.map((x) => (typeof x === 'string' ? x : String(x)));
  }
  const seed = normU64(req.seed, 'seed', 1);
  const cols = normInt(req.cols, 'cols', 80);
  const rows = normInt(req.rows, 'rows', 24);
  const fps = normInt(req.fps, 'fps', 60);
  const maxFrames = normU64(req.max_frames, 'max_frames', 3000);
  const noColor = normBool(req.no_color, false);
  const wrapText = normBool(req.wrap_text, false);
  const xtermColors = normBool(req.xterm_colors, false);
  const anchorCanvas = normAnchor(req.anchor_canvas);
  const anchorText = normAnchor(req.anchor_text);
  return (
    `{"effect":${JSON.stringify(effect)}` +
    `,"input":${JSON.stringify(input)}` +
    `,"options":${JSON.stringify(options)}` +
    `,"seed":${seed}` +
    `,"cols":${cols}` +
    `,"rows":${rows}` +
    `,"fps":${fps}` +
    `,"max_frames":${maxFrames}` +
    `,"no_color":${noColor}` +
    `,"wrap_text":${wrapText}` +
    `,"xterm_colors":${xtermColors}` +
    `,"anchor_canvas":${JSON.stringify(anchorCanvas)}` +
    `,"anchor_text":${JSON.stringify(anchorText)}}`
  );
}

// ---- wasm instance wrapper ----------------------------------------------------------------

export async function loadEngine(opts = {}) {
  let bytes = opts.wasmBytes;
  if (bytes instanceof ArrayBuffer) bytes = new Uint8Array(bytes);
  if (!bytes) {
    const url = opts.wasmUrl ?? new URL('./ttfx_web.wasm', import.meta.url);
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`failed to load ttfx_web.wasm: ${response.status} ${response.statusText}`);
    }
    bytes = new Uint8Array(await response.arrayBuffer());
  }

  const module = await WebAssembly.compile(bytes);
  const imports = WebAssembly.Module.imports(module);
  if (imports.length !== 0) {
    throw new Error(`ttfx_web.wasm must have no imports (found ${imports.length})`);
  }
  const instance = await WebAssembly.instantiate(module, {});
  const e = instance.exports;
  if (typeof e.__wasm_call_ctors === 'function') e.__wasm_call_ctors();

  const required = [
    'memory', 'blood_alloc', 'blood_free',
    'ttfx_web_open', 'ttfx_web_step', 'ttfx_web_frame_len', 'ttfx_web_read_frame',
    'ttfx_web_meta_json', 'ttfx_web_close', 'ttfx_web_export_ttfx', 'ttfx_web_export_html',
    'ttfx_web_banner',
  ];
  for (const name of required) {
    if (name === 'memory' ? !(e.memory instanceof WebAssembly.Memory) : typeof e[name] !== 'function') {
      throw new Error(`ttfx_web.wasm is missing export: ${name}`);
    }
  }

  let poisoned = false;
  let poisonDetail = '';

  function describeTrap(err) {
    let detail = err && err.message ? err.message : String(err);
    try {
      if (typeof e.__blood_last_trap_ptr === 'function') {
        const ptr = e.__blood_last_trap_ptr() >>> 0;
        const dv = new DataView(e.memory.buffer);
        const kind = dv.getInt32(ptr, true);
        const expr = dv.getInt32(ptr + 4, true);
        const namePtr = dv.getUint32(ptr + 8, true) >>> 0;
        const nameLen = dv.getInt32(ptr + 12, true);
        if (kind || expr || nameLen) {
          let fn = '';
          if (namePtr && nameLen > 0 && nameLen < 4096) {
            fn = decoder.decode(new Uint8Array(e.memory.buffer, namePtr, nameLen));
          }
          detail += ` (kind=${kind}${expr ? `, expr=${expr}` : ''}${fn ? `, fn=${fn}` : ''})`;
        }
      }
    } catch {
      // trap record is best-effort diagnostics only
    }
    return detail;
  }

  function poison(err) {
    const detail = describeTrap(err);
    poisoned = true;
    poisonDetail = detail;
    return new Error(`engine trapped: ${detail}`);
  }

  function invoke(fn, ...args) {
    if (poisoned) throw new Error(`engine is locked after a trap: ${poisonDetail}`);
    try {
      return fn(...args);
    } catch (err) {
      if (isTrap(err)) throw poison(err);
      throw err;
    }
  }

  function alloc(size) {
    if (!Number.isSafeInteger(size) || size < 0 || size > 0x7fffffff) {
      throw new Error(`invalid wasm allocation size: ${size}`);
    }
    if (size === 0) return 0;
    const ptr = invoke(e.blood_alloc, size, 16) >>> 0;
    if (ptr === 0) throw new Error('wasm allocation failed');
    if (ptr + size > e.memory.buffer.byteLength) {
      throw new Error('wasm allocation out of bounds');
    }
    return ptr;
  }

  function dealloc(ptr, size) {
    if (!ptr || poisoned) return;
    try {
      e.blood_free(ptr, size);
    } catch (err) {
      if (isTrap(err)) poison(err);
    }
  }

  function bytesView(ptr, len) {
    return new Uint8Array(e.memory.buffer, ptr, len);
  }

  function readErr(ptr, cap) {
    const view = bytesView(ptr, cap);
    let end = view.indexOf(0);
    if (end === -1) end = cap;
    const msg = decoder.decode(view.subarray(0, end)).trim();
    return msg || 'request failed';
  }

  function handleFromBig(raw) {
    return BigInt.asUintN(64, raw);
  }

  function makeSession(rawHandle) {
    const handle = handleFromBig(rawHandle);
    let closed = false;

    return {
      step() {
        if (closed) throw new Error('session is closed');
        return invoke(e.ttfx_web_step, handle) !== 0n;
      },
      frame() {
        if (closed) throw new Error('session is closed');
        const len = Number(handleFromBig(invoke(e.ttfx_web_frame_len, handle)));
        if (len === 0) return '';
        if (!Number.isSafeInteger(len) || len < 0 || len > 0x7fffffff) {
          throw new Error(`invalid frame length: ${len}`);
        }
        const ptr = alloc(len);
        try {
          const got = Number(handleFromBig(invoke(e.ttfx_web_read_frame, handle, ptr, len)));
          const take = Math.min(got, len);
          return decoder.decode(bytesView(ptr, take));
        } finally {
          dealloc(ptr, len);
        }
      },
      meta() {
        if (closed) throw new Error('session is closed');
        let cap = 512;
        for (let attempt = 0; attempt < 3; attempt++) {
          const ptr = alloc(cap);
          const allocSize = cap;
          try {
            const need = Number(handleFromBig(invoke(e.ttfx_web_meta_json, handle, ptr, cap)));
            if (need === 0) throw new Error('invalid session handle');
            if (need > cap) {
              cap = need;
              continue;
            }
            return JSON.parse(decoder.decode(bytesView(ptr, need)));
          } finally {
            dealloc(ptr, allocSize);
          }
        }
        throw new Error('failed to read session metadata');
      },
      close() {
        if (closed) return;
        closed = true;
        if (poisoned) return;
        try {
          invoke(e.ttfx_web_close, handle);
        } catch {
          // A trap while closing leaves the engine poisoned; swallow cleanup errors.
        }
      },
    };
  }

  function open(req) {
    const reqBytes = encoder.encode(serializeRequest(req));
    const reqSize = Math.max(1, reqBytes.length);
    const reqPtr = alloc(reqSize);
    const errPtr = alloc(ERR_CAP);
    try {
      new Uint8Array(e.memory.buffer, errPtr, ERR_CAP).fill(0);
      if (reqBytes.length > 0) bytesView(reqPtr, reqBytes.length).set(reqBytes);
      const raw = invoke(e.ttfx_web_open, reqPtr, reqBytes.length, errPtr, ERR_CAP);
      const handle = handleFromBig(raw);
      if (handle === 0n) throw new Error(readErr(errPtr, ERR_CAP));
      return makeSession(handle);
    } finally {
      dealloc(errPtr, ERR_CAP);
      dealloc(reqPtr, reqSize);
    }
  }

  function runExport(exportFn, req, arg, asString) {
    const reqBytes = encoder.encode(serializeRequest(req));
    const argBytes = encoder.encode(arg === undefined || arg === null ? '' : String(arg));
    const reqSize = Math.max(1, reqBytes.length);
    const argSize = Math.max(1, argBytes.length);
    const reqPtr = alloc(reqSize);
    const argPtr = alloc(argSize);
    const errPtr = alloc(ERR_CAP);
    let outPtr = 0;
    let outSize = 0;
    try {
      new Uint8Array(e.memory.buffer, errPtr, ERR_CAP).fill(0);
      if (reqBytes.length > 0) bytesView(reqPtr, reqBytes.length).set(reqBytes);
      if (argBytes.length > 0) bytesView(argPtr, argBytes.length).set(argBytes);

      const needRaw = invoke(
        exportFn,
        reqPtr, reqBytes.length, argPtr, argBytes.length, 0, 0, errPtr, ERR_CAP,
      );
      const needBig = handleFromBig(needRaw);
      if (needBig === 0n) throw new Error(readErr(errPtr, ERR_CAP));
      if (needBig > BigInt(Number.MAX_SAFE_INTEGER) || needBig > 0x7fffffffn) {
        throw new Error(`exported output is too large: ${needBig} bytes`);
      }
      const needed = Number(needBig);
      outPtr = alloc(needed);
      outSize = needed;
      new Uint8Array(e.memory.buffer, errPtr, ERR_CAP).fill(0);

      const gotRaw = invoke(
        exportFn,
        reqPtr, reqBytes.length, argPtr, argBytes.length, outPtr, needed, errPtr, ERR_CAP,
      );
      const gotBig = handleFromBig(gotRaw);
      if (gotBig !== needBig) {
        const msg = gotBig === 0n ? readErr(errPtr, ERR_CAP) : `export size mismatch: ${gotBig}`;
        throw new Error(msg);
      }
      const out = bytesView(outPtr, needed).slice();
      return asString ? decoder.decode(out) : out;
    } finally {
      dealloc(outPtr, outSize);
      dealloc(errPtr, ERR_CAP);
      dealloc(argPtr, argSize);
      dealloc(reqPtr, reqSize);
    }
  }

  async function banner(text, options = {}) {
    if (options !== undefined && options !== null && typeof options !== 'object') {
      throw new Error('banner options must be an object');
    }
    const reqBytes = encoder.encode(serializeBannerRequest(text, options));
    const reqSize = Math.max(1, reqBytes.length);
    const reqPtr = alloc(reqSize);
    const errPtr = alloc(ERR_CAP);
    let outPtr = 0;
    let outSize = 0;
    try {
      new Uint8Array(e.memory.buffer, errPtr, ERR_CAP).fill(0);
      if (reqBytes.length > 0) bytesView(reqPtr, reqBytes.length).set(reqBytes);

      const needRaw = invoke(e.ttfx_web_banner, reqPtr, reqBytes.length, 0, 0, errPtr, ERR_CAP);
      const needBig = handleFromBig(needRaw);
      if (needBig === 0n) throw new Error(readErr(errPtr, ERR_CAP));
      if (needBig > BigInt(Number.MAX_SAFE_INTEGER) || needBig > 0x7fffffffn) {
        throw new Error(`banner output is too large: ${needBig} bytes`);
      }
      const needed = Number(needBig);
      outPtr = alloc(needed);
      outSize = needed;
      new Uint8Array(e.memory.buffer, errPtr, ERR_CAP).fill(0);

      const gotRaw = invoke(
        e.ttfx_web_banner,
        reqPtr, reqBytes.length, outPtr, needed, errPtr, ERR_CAP,
      );
      const gotBig = handleFromBig(gotRaw);
      if (gotBig !== needBig) {
        const msg = gotBig === 0n ? readErr(errPtr, ERR_CAP) : `banner size mismatch: ${gotBig}`;
        throw new Error(msg);
      }
      return parseBannerResult(decoder.decode(bytesView(outPtr, needed)));
    } finally {
      dealloc(outPtr, outSize);
      dealloc(errPtr, ERR_CAP);
      dealloc(reqPtr, reqSize);
    }
  }

  const engine = {
    open,
    banner,
    renderAll(req) {
      const session = open(req);
      const frames = [];
      try {
        while (session.step()) frames.push(session.frame());
        const meta = session.meta();
        return { frames, meta };
      } finally {
        session.close();
      }
    },
    exportTtfx(req, label) {
      return runExport(e.ttfx_web_export_ttfx, req, label, false);
    },
    exportHtml(req, title) {
      return runExport(e.ttfx_web_export_html, req, title, true);
    },
  };

  if (typeof e.ttfx_web_version === 'function') engine.version = e.ttfx_web_version() >>> 0;
  return engine;
}
