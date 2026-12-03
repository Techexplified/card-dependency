import { createTrelloStorageAdapter } from './links/trelloStorageAdapter.js';

let trelloClient = null;
let adapter = createTrelloStorageAdapter(() => trelloClient);

export function initLinkStore(t) {
  trelloClient = t ?? null;
}

export function setLinkStoreAdapter(customAdapter) {
  adapter = customAdapter;
}

export function resetLinkStoreAdapter() {
  adapter = createTrelloStorageAdapter(() => trelloClient);
}

export function listLinks() {
  return adapter.listLinks();
}

export function addLink(link) {
  return adapter.addLink(link);
}

export function removeLink(id) {
  return adapter.removeLink(id);
}
