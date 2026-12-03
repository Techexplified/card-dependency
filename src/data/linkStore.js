import { createTrelloStorageAdapter } from './links/trelloStorageAdapter.js';

/**
 * Public link-store interface isolating storage implementation from trelloSource.
 *
 * Methods:
 * - listLinks() -> Promise<Array<{ id, blockerId, blockedId, createdAt, view }>>
 * - addLink(link) -> Promise<Link>
 * - removeLink(id) -> Promise<boolean>
 * - getUsage() -> Promise<{ count: number, capacity: number, ratio: number }>
 */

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

export function getUsage() {
  return adapter.getUsage();
}
