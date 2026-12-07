import { createTrelloMemberStorageAdapter } from './settings/trelloMemberStorageAdapter.js';

/**
 * Public per-user Display Settings store.
 *
 * Methods:
 * - loadSettings() -> Promise<Settings>
 * - saveSettings(settings) -> Promise<void>
 *
 * Delegates to trelloMemberStorageAdapter by default; uses gated settingsStub
 * ONLY when import.meta.env.VITE_ENABLE_STUBS === 'true' and ?source=stub.
 */

let trelloClient = null;
let adapter = createTrelloMemberStorageAdapter(() => trelloClient);

function isStubSourceSelected() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('source') === 'stub';
}

export function initSettingsStore(t) {
  trelloClient = t ?? null;
}

export function setSettingsAdapter(customAdapter) {
  adapter = customAdapter;
}

export function resetSettingsAdapter() {
  adapter = createTrelloMemberStorageAdapter(() => trelloClient);
}

export async function loadSettings() {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./settingsStub.js');
    return stub.loadSettings();
  }
  return adapter.loadSettings();
}

export async function saveSettings(settings) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./settingsStub.js');
    return stub.saveSettings(settings);
  }
  return adapter.saveSettings(settings);
}
