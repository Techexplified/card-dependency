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
 * TODO: Scope is the current board only, so reads can use t.cards()/REST client-side; link storage will need our own database.
 * TODO: Implement src/data/trelloSource.js with this same interface once Trello API and backend storage are connected.
 * TODO: Real trelloSource.js will need link storage in our own database.
 * TODO: Status derivation is undefined and must be defined with the backend.
 * TODO: Trello caps cards-on-board calls at 1000 so handle truncation.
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

export function openCard(cardId) {
  if (import.meta.env.VITE_ENABLE_STUBS === 'true') {
    import('./stubSource.js').then((stub) => stub.openCard(cardId)).catch(() => {});
  }
}
