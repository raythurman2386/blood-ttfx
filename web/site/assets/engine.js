// SPDX-FileCopyrightText: Copyright (c) 2026 blood-ttfx contributors
// SPDX-License-Identifier: MIT
// Thin lazy loader for the real ttfx wasm bridge (./ttfx-bridge.js).
// The bridge is authored in web/wasm; this module only imports it on demand
// and turns load failures into readable errors for the UI.

let enginePromise = null;

export function loadEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      let mod;
      try {
        mod = await import('./ttfx-bridge.js');
      } catch (err) {
        throw new Error('engine bridge is not available yet (assets/ttfx-bridge.js). ' + (err && err.message ? err.message : ''));
      }
      if (!mod || typeof mod.loadEngine !== 'function') {
        throw new Error('engine bridge is missing loadEngine()');
      }
      try {
        return await mod.loadEngine();
      } catch (err) {
        throw new Error('could not load the wasm engine: ' + (err && err.message ? err.message : String(err)));
      }
    })();
    enginePromise.catch(() => { enginePromise = null; });
  }
  return enginePromise;
}

export function resetEngine() {
  enginePromise = null;
}
