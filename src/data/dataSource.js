import * as trelloSource from './trelloSource.js';
import { initSettingsStore } from './settingsStore.js';

/**
 * Public data interface for Card Dependencies V2.
 *
 * Delegates to trelloSource.js by default.
 * Stub mode is enabled ONLY when import.meta.env.VITE_ENABLE_STUBS === 'true'
 * AND the page URL contains ?source=stub (dynamic imports keep stubs out of prod builds).
 */

function isStubSourceSelected() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('source') === 'stub';
}

export function init(t) {
  trelloSource.init(t);
  initSettingsStore(t);
}

export function invalidateCache() {
  trelloSource.invalidateSnapshotCache();
}

export async function loadBoardDependencies(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./stubSource.js');
    return stub.loadBoardDependencies();
  }
  return trelloSource.loadBoardDependencies(params);
}

export async function queryDependencies(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./dependenciesStub.js');
    return stub.queryDependencies(params);
  }
  return trelloSource.queryDependencies(params);
}

export async function getDependencyFilterOptions(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    if (params.context === 'map') {
      const mapStub = await import('./mapStub.js');
      return mapStub.getDependencyFilterOptions();
    }
    const stub = await import('./dependenciesStub.js');
    return stub.getDependencyFilterOptions();
  }
  return trelloSource.getDependencyFilterOptions(params);
}

export async function searchCards(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    if (params.context === 'map') {
      const mapStub = await import('./mapStub.js');
      return mapStub.searchCards(params);
    }
    const stub = await import('./dependenciesStub.js');
    return stub.searchCards(params);
  }
  return trelloSource.searchCards(params);
}

export async function validateDependency(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./dependenciesStub.js');
    return stub.validateDependency(params);
  }
  return trelloSource.validateDependency(params);
}

export async function createDependency(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./dependenciesStub.js');
    return stub.createDependency(params);
  }
  return trelloSource.createDependency(params);
}

export async function getUsage() {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./dependenciesStub.js');
    return stub.getUsage();
  }
  return trelloSource.getUsage();
}

export async function queryBlockedCards(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./blockedStub.js');
    return stub.queryBlockedCards(params);
  }
  return trelloSource.queryBlockedCards(params);
}

export async function getBlockedFilterOptions(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./blockedStub.js');
    return stub.getBlockedFilterOptions();
  }
  return trelloSource.getBlockedFilterOptions(params);
}

/**
 * Returns the 1-hop Dependency Map neighborhood ({ selected, blockers, dependents })
 * for `cardId`, built from the current board snapshot and a fresh link-store read.
 */
export async function getCardNeighborhood(cardId, params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./mapStub.js');
    return stub.getCardNeighborhood(cardId, params);
  }
  return trelloSource.getCardNeighborhood(cardId, params);
}

/**
 * Returns the default center card id for Dependency Map (card blocking the most
 * unresolved links, ties broken by oldest waiting), or null when there are no links.
 */
export async function getDefaultMapCardId(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    const stub = await import('./mapStub.js');
    return stub.getDefaultMapCardId(params);
  }
  return trelloSource.getDefaultMapCardId(params);
}

export function openCard(cardId) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    import('./stubSource.js').then((stub) => stub.openCard(cardId)).catch(() => {});
    return;
  }
  trelloSource.openCard(cardId);
}
