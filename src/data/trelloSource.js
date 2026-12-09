import { ADD_DEPENDENCY_ERRORS } from '../config/addDependency.js';
import {
  CARD_TRUNCATION_THRESHOLD,
  DONE_LIST_NAMES,
  getNowIso,
  getNowMs,
  LINK_CAPACITY,
  NOT_STARTED_LIST_NAMES,
  SNAPSHOT_CACHE_TTL_MS,
  TRELLO_DATA_COPY,
} from '../config/trelloData.js';
import {
  buildBlockedCardRows,
  buildDependencyRows,
  buildOverviewRawModel,
  partitionLinksBySnapshot,
} from '../selectors/boardBuilders.js';
import { filterBlockedCards, sortBlockedCards } from '../selectors/blocked.js';
import { queryDependenciesSelector } from '../selectors/dependencies.js';
import { toLink, validateDependencyLink } from '../selectors/dependencyLinks.js';
import { buildNeighborhood, selectDefaultMapCardId } from '../selectors/map.js';
import { bumpDataVersion, subscribeDataVersion } from '../state/dataVersion.js';
import { addLink, getUsage as getLinkStoreUsage, initLinkStore, listLinks } from './linkStore.js';

const BOARD_BUILDER_CONFIG = {
  doneListNames: DONE_LIST_NAMES,
  notStartedListNames: NOT_STARTED_LIST_NAMES,
};

let trelloClient = null;
let cachedSnapshot = null;
let cachedAtMs = 0;
let inFlightSnapshot = null;

function createTypedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function getErrorMessage(err, fallback) {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function invalidateSnapshotCache() {
  cachedSnapshot = null;
  cachedAtMs = 0;
  inFlightSnapshot = null;
}

subscribeDataVersion(() => {
  invalidateSnapshotCache();
});

export function init(t) {
  trelloClient = t ?? null;
  initLinkStore(trelloClient);
  invalidateSnapshotCache();
}

export async function loadSnapshot({ forceRefresh = false } = {}) {
  if (!trelloClient) {
    throw createTypedError('not_initialized', TRELLO_DATA_COPY.notInitializedError);
  }

  if (forceRefresh) {
    invalidateSnapshotCache();
  }

  const nowMs = getNowMs();
  if (
    !forceRefresh &&
    cachedSnapshot &&
    nowMs - cachedAtMs < SNAPSHOT_CACHE_TTL_MS
  ) {
    return cachedSnapshot;
  }

  if (inFlightSnapshot) {
    return inFlightSnapshot;
  }

  inFlightSnapshot = (async () => {
    let rawCards;
    let rawLists;
    let rawBoard;

    try {
      // Note: Trello Power-Up t.cards() uses 'members' (returning member objects) rather than REST-only 'idMembers'.
      [rawCards, rawLists, rawBoard] = await Promise.all([
        trelloClient.cards(
          'id',
          'name',
          'idList',
          'due',
          'dueComplete',
          'members',
          'closed'
        ),
        trelloClient.lists('id', 'name'),
        trelloClient.board('members'),
      ]);
    } catch {
      throw createTypedError('snapshot_failed', TRELLO_DATA_COPY.snapshotLoadError);
    }

    const cardList = Array.isArray(rawCards) ? rawCards : [];
    const truncated = cardList.length >= CARD_TRUNCATION_THRESHOLD;

    const lists = [];
    if (Array.isArray(rawLists)) {
      for (const list of rawLists) {
        if (!list || !list.id) continue;
        lists.push({
          id: list.id,
          name: list.name ?? '',
        });
      }
    }

    const listNameById = new Map(lists.map((list) => [list.id, list.name]));

    const members = [];
    if (Array.isArray(rawBoard?.members)) {
      for (const member of rawBoard.members) {
        if (!member || !member.id) continue;
        members.push({
          id: member.id,
          name: member.fullName || member.username || '',
        });
      }
    }

    const cards = [];
    for (const card of cardList) {
      if (!card || !card.id || card.closed) continue;

      const memberIds = Array.isArray(card.members)
        ? card.members.map((member) => member?.id).filter(Boolean)
        : Array.isArray(card.idMembers)
          ? card.idMembers
          : [];

      cards.push({
        id: card.id,
        title: card.name ?? '',
        listId: card.idList ?? '',
        listName: listNameById.get(card.idList) ?? '',
        due: card.due ?? null,
        dueComplete: Boolean(card.dueComplete),
        memberIds,
      });
    }

    const snapshot = {
      cards,
      lists,
      members,
      truncated,
    };

    cachedSnapshot = snapshot;
    cachedAtMs = getNowMs();
    return snapshot;
  })();

  try {
    return await inFlightSnapshot;
  } finally {
    inFlightSnapshot = null;
  }
}

export async function loadBoardDependencies({ forceRefresh = false } = {}) {
  try {
    const [snapshot, links] = await Promise.all([
      loadSnapshot({ forceRefresh }),
      listLinks(),
    ]);
    return buildOverviewRawModel(snapshot, links, getNowMs(), BOARD_BUILDER_CONFIG);
  } catch (err) {
    return {
      error: getErrorMessage(err, TRELLO_DATA_COPY.snapshotLoadError),
      code: err?.code ?? 'load_failed',
    };
  }
}

export async function queryDependencies(params = {}) {
  try {
    const [snapshot, links] = await Promise.all([
      loadSnapshot({ forceRefresh: Boolean(params.forceRefresh) }),
      listLinks(),
    ]);
    const { rows, staleCount } = buildDependencyRows(
      snapshot,
      links,
      getNowMs(),
      BOARD_BUILDER_CONFIG
    );
    const paged = queryDependenciesSelector(rows, params);
    return {
      ...paged,
      truncated: snapshot.truncated,
      staleCount,
    };
  } catch (err) {
    return {
      items: [],
      total: 0,
      page: params.page ?? 1,
      pageSize: params.pageSize ?? 5,
      truncated: false,
      error: getErrorMessage(err, TRELLO_DATA_COPY.snapshotLoadError),
      code: err?.code ?? 'load_failed',
    };
  }
}

export async function getDependencyFilterOptions({ forceRefresh = false } = {}) {
  try {
    const snapshot = await loadSnapshot({ forceRefresh });
    return {
      lists: snapshot.lists.map((list) => ({ id: list.name, name: list.name })),
    };
  } catch (err) {
    return {
      lists: [],
      error: getErrorMessage(err, TRELLO_DATA_COPY.snapshotLoadError),
      code: err?.code ?? 'load_failed',
    };
  }
}

export async function queryBlockedCards(params = {}) {
  try {
    const [snapshot, links] = await Promise.all([
      loadSnapshot({ forceRefresh: Boolean(params.forceRefresh) }),
      listLinks(),
    ]);
    const { rows, summary, now, staleCount } = buildBlockedCardRows(
      snapshot,
      links,
      getNowMs(),
      BOARD_BUILDER_CONFIG
    );
    const filtered = filterBlockedCards(rows, params);
    const sorted = sortBlockedCards(filtered, params);
    return {
      items: sorted,
      summary,
      now,
      truncated: snapshot.truncated,
      staleCount,
    };
  } catch (err) {
    return {
      items: [],
      summary: { blocked: 0, overdueBlockers: 0, waiting7: 0 },
      now: null,
      truncated: false,
      error: getErrorMessage(err, TRELLO_DATA_COPY.snapshotLoadError),
      code: err?.code ?? 'load_failed',
    };
  }
}

export async function getBlockedFilterOptions({ forceRefresh = false } = {}) {
  try {
    const snapshot = await loadSnapshot({ forceRefresh });
    return {
      lists: snapshot.lists.map((list) => ({ id: list.name, name: list.name })),
      members: snapshot.members,
    };
  } catch (err) {
    return {
      lists: [],
      members: [],
      error: getErrorMessage(err, TRELLO_DATA_COPY.snapshotLoadError),
      code: err?.code ?? 'load_failed',
    };
  }
}

export async function searchCards({ query = '', limit = 50, excludeId = null } = {}) {
  try {
    const snapshot = await loadSnapshot();
    const normalizedQuery = query.trim().toLowerCase();
    const results = [];

    for (const card of snapshot.cards) {
      if (excludeId && card.id === excludeId) continue;
      if (normalizedQuery && !card.title.toLowerCase().includes(normalizedQuery)) {
        continue;
      }
      results.push({
        id: card.id,
        title: card.title,
        listName: card.listName,
      });
      if (results.length >= Math.max(1, limit)) {
        break;
      }
    }

    return results;
  } catch (err) {
    return {
      error: getErrorMessage(err, ADD_DEPENDENCY_ERRORS.searchFailed),
      code: err?.code ?? 'search_failed',
    };
  }
}

export async function validateDependency({ primaryId, relatedId, relationType }) {
  try {
    const links = await listLinks();
    return validateDependencyLink(
      links,
      { primaryId, relatedId, relationType },
      ADD_DEPENDENCY_ERRORS
    );
  } catch (err) {
    return {
      ok: false,
      code: err?.code ?? 'storage_read_failed',
      message: getErrorMessage(err, ADD_DEPENDENCY_ERRORS.validateFailed),
    };
  }
}

export async function createDependency({ primaryId, relatedId, relationType }) {
  const validation = await validateDependency({ primaryId, relatedId, relationType });
  if (!validation.ok) {
    throw createTypedError(validation.code, validation.message);
  }

  const normalized = toLink(primaryId, relatedId, relationType);
  const link = {
    id: `${normalized.blockerId}:${normalized.blockedId}`,
    blockerId: normalized.blockerId,
    blockedId: normalized.blockedId,
    createdAt: getNowIso(),
    view: relationType === 'blocks' ? 'blocks' : 'depends_on',
  };

  await addLink(link);
  invalidateSnapshotCache();
  bumpDataVersion();

  return { ok: true, id: link.id };
}

export async function getUsage() {
  try {
    return await getLinkStoreUsage();
  } catch (err) {
    return {
      count: 0,
      capacity: LINK_CAPACITY,
      ratio: 0,
      error: getErrorMessage(err, TRELLO_DATA_COPY.linkReadError),
      code: err?.code ?? 'storage_read_failed',
    };
  }
}

export function openCard(cardId) {
  if (!trelloClient || typeof trelloClient.showCard !== 'function') {
    return;
  }
  try {
    const res = trelloClient.showCard(cardId);
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Silent UI-safe no-op if Trello showCard is unavailable or rejects.
  }
}

/**
 * Returns the 1-hop Dependency Map neighborhood ({ selected, blockers, dependents })
 * for `cardId` using the cached board snapshot and a fresh link-store read.
 */
export async function getCardNeighborhood(cardId, { forceRefresh = false } = {}) {
  try {
    const [snapshot, links] = await Promise.all([
      loadSnapshot({ forceRefresh }),
      listLinks(),
    ]);
    const { validLinks } = partitionLinksBySnapshot(snapshot, links);
    const neighborhood = buildNeighborhood(
      cardId,
      snapshot,
      validLinks,
      getNowMs(),
      BOARD_BUILDER_CONFIG
    );
    return {
      ...neighborhood,
      hasAnyLinks: validLinks.length > 0,
      truncated: snapshot.truncated,
    };
  } catch (err) {
    return {
      selected: null,
      blockers: [],
      dependents: [],
      hasAnyLinks: false,
      truncated: false,
      error: getErrorMessage(err, TRELLO_DATA_COPY.snapshotLoadError),
      code: err?.code ?? 'load_failed',
    };
  }
}

/**
 * Returns the id of the card that currently blocks the most unresolved links
 * (ties broken by oldest waiting), or null when the board has no valid links.
 */
export async function getDefaultMapCardId({ forceRefresh = false } = {}) {
  const [snapshot, links] = await Promise.all([
    loadSnapshot({ forceRefresh }),
    listLinks(),
  ]);
  return selectDefaultMapCardId(snapshot, links, getNowMs(), BOARD_BUILDER_CONFIG);
}
