import * as trelloSource from './trelloSource.js';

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
    const stub = await import('./dependenciesStub.js');
    return stub.getDependencyFilterOptions();
  }
  return trelloSource.getDependencyFilterOptions(params);
}

export async function searchCards(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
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

export function openCard(cardId) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true' && isStubSourceSelected()) {
    import('./stubSource.js').then((stub) => stub.openCard(cardId)).catch(() => {});
    return;
  }
  trelloSource.openCard(cardId);
}
