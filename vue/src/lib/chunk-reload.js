// A deploy replaces the hashed page chunks, so a tab opened before it still asks for
// the old file names when it first opens a lazy page (Devices, Repositories, ...) and
// the browser reports "Importing a module script failed" (Safari), "Failed to fetch
// dynamically imported module" (Chrome) or "error loading dynamically imported module"
// (Firefox). One full reload loads the new index and its new chunk names. A second
// failure within RELOAD_GUARD_MS is not reloaded again, so a chunk that is really
// missing cannot loop the tab; it surfaces as the plain error instead.

const RELOAD_GUARD_KEY = 'thinx.chunkReloadAt';
const RELOAD_GUARD_MS = 30000;
const CHUNK_ERROR = /Importing a module script failed|Failed to fetch dynamically imported module|error loading dynamically imported module|Unable to preload CSS/i;

export function isChunkLoadError(error) {
  const message = (error && (error.message || String(error))) || '';
  return CHUNK_ERROR.test(message);
}

// Returns true when it started a reload.
export function reloadForNewDeploy(storage = window.sessionStorage, location = window.location, now = Date.now()) {
  try {
    const last = Number(storage.getItem(RELOAD_GUARD_KEY) || 0);
    if (now - last < RELOAD_GUARD_MS) return false;
    storage.setItem(RELOAD_GUARD_KEY, String(now));
  } catch (e) {
    // No sessionStorage (private mode quota): no loop guard, so do not reload.
    return false;
  }
  location.reload();
  return true;
}

export function installChunkReload(router) {
  // Vite's own event for a failed preload of a dynamic import's dependencies.
  window.addEventListener('vite:preloadError', (event) => {
    if (reloadForNewDeploy()) event.preventDefault();
  });
  // The import of the route component itself.
  router.onError((error, to) => {
    if (!isChunkLoadError(error)) return;
    // Land on the page the user clicked after the reload.
    if (to && to.fullPath) {
      try { window.history.replaceState(window.history.state, '', '#' + to.fullPath); } catch (e) { /* keep the current URL */ }
    }
    reloadForNewDeploy();
  });
}
