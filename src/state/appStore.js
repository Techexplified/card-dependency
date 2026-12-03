const appState = {
  activeView: 'overview',
  mapSelectedCardId: null,
};

const listeners = new Set();

function notify() {
  for (const listener of listeners) {
    listener({ ...appState });
  }
}

export function getAppState() {
  return { ...appState };
}

export function setActiveView(viewId) {
  if (!viewId || appState.activeView === viewId) return;
  appState.activeView = viewId;
  notify();
}

export function setMapSelectedCardId(cardId) {
  const nextId = cardId ?? null;
  if (appState.mapSelectedCardId === nextId) return;
  appState.mapSelectedCardId = nextId;
  notify();
}

/**
 * Opens the Dependency Map view centered on the provided cardId.
 *
 * TODO: Wire future entry points from:
 * - Overview rows (Needs attention cards)
 * - Dependencies table rows
 * - Blocked Cards table rows
 */
export function openDependencyMap(cardId) {
  appState.mapSelectedCardId = cardId ?? null;
  appState.activeView = 'dependency-map';
  notify();
}

export function subscribeAppStore(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
