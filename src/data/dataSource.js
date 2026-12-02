/**
 * Public data interface for Card Dependencies V2.
 *
 * Overview contract:
 * - loadBoardDependencies() -> Promise<{ now, cards, links } | { error: string }>
 * - openCard(cardId) -> void
 *
 * Dependencies view contract:
 * - queryDependencies({ search, listId, type, status, sortKey, sortDir, page, pageSize })
 *   -> Promise<{ items, total, page, pageSize, error?: string }>
 *   Row shape:
 *   {
 *     id: string,
 *     card: { id: string, title: string, listName: string },
 *     type: 'depends_on' | 'blocks',
 *     related: { id: string, title: string },
 *     status: 'blocked' | 'in_progress' | 'waiting' | 'resolved',
 *     waitingDays: number | null
 *   }
 * - getDependencyFilterOptions() -> Promise<{ lists: Array<{id, name}>, error?: string }>
 *
 * Blocked Cards view contract:
 * - queryBlockedCards({ search, waitingMin, listId, assigneeId, sortKey, sortDir })
 *   -> Promise<{ items, summary: { blocked, overdueBlockers, waiting7 }, now, error?: string }>
 *   Row shape:
 *   {
 *     card: { id: string, title: string, listName: string, due: string | null, dueComplete: boolean, memberIds: string[] },
 *     blockedBy: Array<{ id: string, title: string, due: string | null, dueComplete: boolean }>,
 *     waitingDays: number | null
 *   }
 *   summary is always computed from the full unfiltered dataset.
 * - getBlockedFilterOptions() -> Promise<{ lists: Array<{id, name}>, members: Array<{id, name}>, error?: string }>
 *
 * TODO: Scope is the current board only, so reads can use t.cards()/REST client-side; link storage will need our own database.
 * TODO: Trello has no "blocked since" field, so waitingDays needs link creation time from our own storage.
 * TODO: Trello caps cards-on-board calls at 1000, handle truncation.
 * TODO: Real blocker links need our own database; implement src/data/trelloSource.js with this same interface later.
 * TODO: Status derivation is undefined and must be defined with the backend.
 * TODO: Real pagination may move server-side.
 */

const NOT_CONNECTED_MESSAGE = 'Data source not connected yet';

export async function loadBoardDependencies() {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true') {
    const stub = await import('./stubSource.js');
    return stub.loadBoardDependencies();
  }
  return { error: NOT_CONNECTED_MESSAGE };
}

export async function queryDependencies(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true') {
    const stub = await import('./dependenciesStub.js');
    return stub.queryDependencies(params);
  }
  return {
    items: [],
    total: 0,
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 5,
    error: NOT_CONNECTED_MESSAGE,
  };
}

export async function getDependencyFilterOptions() {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true') {
    const stub = await import('./dependenciesStub.js');
    return stub.getDependencyFilterOptions();
  }
  return {
    lists: [],
    error: NOT_CONNECTED_MESSAGE,
  };
}

export async function queryBlockedCards(params = {}) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true') {
    const stub = await import('./blockedStub.js');
    return stub.queryBlockedCards(params);
  }
  return {
    items: [],
    summary: { blocked: 0, overdueBlockers: 0, waiting7: 0 },
    now: null,
    error: NOT_CONNECTED_MESSAGE,
  };
}

export async function getBlockedFilterOptions() {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true') {
    const stub = await import('./blockedStub.js');
    return stub.getBlockedFilterOptions();
  }
  return {
    lists: [],
    members: [],
    error: NOT_CONNECTED_MESSAGE,
  };
}

export function openCard(cardId) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true') {
    import('./stubSource.js').then((stub) => stub.openCard(cardId)).catch(() => {});
  }
}
