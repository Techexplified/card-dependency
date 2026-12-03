import {
  DONE_LIST_NAMES,
  NOT_STARTED_LIST_NAMES,
} from '../config/trelloData.js';
import { THRESHOLDS } from '../config/overview.js';
import { selectOverviewMetrics } from './overview.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Pure builders transforming a normalized board snapshot + link store records
 * into the exact shapes consumed by Overview, Dependencies, and Blocked Cards.
 *
 * TODO: Clean up stale links whose blocker or blocked card is no longer in the snapshot.
 */

function normalizeName(name) {
  return String(name ?? '').trim().toLowerCase();
}

function buildNameSet(names) {
  return new Set((names ?? []).map(normalizeName));
}

export function wholeDaysBetween(createdAt, nowMs) {
  const createdMs =
    typeof createdAt === 'number' ? createdAt : Date.parse(createdAt);
  if (Number.isNaN(createdMs) || !Number.isFinite(nowMs) || nowMs <= createdMs) {
    return 0;
  }
  return Math.max(0, Math.floor((nowMs - createdMs) / DAY_MS));
}

export function isComplete(card, config = {}) {
  if (!card) return false;
  if (card.dueComplete) return true;
  const doneSet = buildNameSet(config.doneListNames ?? DONE_LIST_NAMES);
  return doneSet.has(normalizeName(card.listName));
}

export function partitionLinksBySnapshot(snapshot, links) {
  const cardById = new Map((snapshot?.cards ?? []).map((card) => [card.id, card]));
  const validLinks = [];
  let staleCount = 0;

  for (const link of links ?? []) {
    if (!cardById.has(link.blockerId) || !cardById.has(link.blockedId)) {
      staleCount += 1;
      continue;
    }
    validLinks.push(link);
  }

  return { cardById, validLinks, staleCount };
}

export function buildOverviewRawModel(snapshot, links, nowMs, config = {}) {
  const { validLinks, staleCount } = partitionLinksBySnapshot(snapshot, links);

  const cards = (snapshot?.cards ?? []).map((card) => ({
    id: card.id,
    title: card.title,
    due: card.due,
    dueComplete: isComplete(card, config),
  }));

  const normalizedLinks = validLinks.map((link) => ({
    blockerId: link.blockerId,
    blockedId: link.blockedId,
    createdAt: link.createdAt,
  }));

  return {
    now: new Date(nowMs).toISOString(),
    cards,
    links: normalizedLinks,
    staleCount,
  };
}

export function buildDependencyRows(snapshot, links, nowMs, config = {}) {
  const { cardById, validLinks, staleCount } = partitionLinksBySnapshot(snapshot, links);
  const notStartedSet = buildNameSet(
    config.notStartedListNames ?? NOT_STARTED_LIST_NAMES
  );

  // Default order: oldest link first
  const orderedLinks = [...validLinks].sort((a, b) => {
    const aMs = Date.parse(a.createdAt) || 0;
    const bMs = Date.parse(b.createdAt) || 0;
    return aMs - bMs;
  });

  const rows = orderedLinks.map((link) => {
    const blocker = cardById.get(link.blockerId);
    const blocked = cardById.get(link.blockedId);
    const blockerDone = isComplete(blocker, config);
    const view = link.view === 'blocks' ? 'blocks' : 'depends_on';

    if (view === 'depends_on') {
      let status = 'blocked';
      if (blockerDone) {
        status = 'resolved';
      } else if (notStartedSet.has(normalizeName(blocker.listName))) {
        status = 'waiting';
      }

      return {
        id: link.id,
        card: {
          id: blocked.id,
          title: blocked.title,
          listName: blocked.listName,
        },
        type: 'depends_on',
        related: {
          id: blocker.id,
          title: blocker.title,
        },
        status,
        waitingDays: blockerDone ? null : wholeDaysBetween(link.createdAt, nowMs),
      };
    }

    return {
      id: link.id,
      card: {
        id: blocker.id,
        title: blocker.title,
        listName: blocker.listName,
      },
      type: 'blocks',
      related: {
        id: blocked.id,
        title: blocked.title,
      },
      status: blockerDone ? 'resolved' : 'in_progress',
      waitingDays: null,
    };
  });

  return { rows, staleCount };
}

export function buildBlockedCardRows(snapshot, links, nowMs, config = {}) {
  const { cardById, validLinks, staleCount } = partitionLinksBySnapshot(snapshot, links);
  const overviewRaw = buildOverviewRawModel(snapshot, validLinks, nowMs, config);
  const overviewMetrics = selectOverviewMetrics(overviewRaw, THRESHOLDS);

  const unresolvedIncomingByBlockedId = new Map();
  for (const link of validLinks) {
    const blocker = cardById.get(link.blockerId);
    if (!blocker || isComplete(blocker, config)) continue;

    if (!unresolvedIncomingByBlockedId.has(link.blockedId)) {
      unresolvedIncomingByBlockedId.set(link.blockedId, []);
    }
    unresolvedIncomingByBlockedId.get(link.blockedId).push(link);
  }

  const rows = [];
  for (const card of snapshot?.cards ?? []) {
    if (isComplete(card, config)) continue;

    const unresolvedLinks = unresolvedIncomingByBlockedId.get(card.id);
    if (!unresolvedLinks || unresolvedLinks.length === 0) continue;

    const blockerById = new Map();
    let oldestLinkMs = null;

    for (const link of unresolvedLinks) {
      const blocker = cardById.get(link.blockerId);
      if (!blocker) continue;
      if (!blockerById.has(blocker.id)) {
        blockerById.set(blocker.id, {
          id: blocker.id,
          title: blocker.title,
          due: blocker.due,
          dueComplete: isComplete(blocker, config),
        });
      }

      const createdMs = Date.parse(link.createdAt);
      if (!Number.isNaN(createdMs)) {
        oldestLinkMs = oldestLinkMs == null ? createdMs : Math.min(oldestLinkMs, createdMs);
      }
    }

    rows.push({
      card: {
        id: card.id,
        title: card.title,
        listName: card.listName,
        due: card.due,
        dueComplete: isComplete(card, config),
        memberIds: card.memberIds ?? [],
      },
      blockedBy: Array.from(blockerById.values()),
      waitingDays: oldestLinkMs == null ? null : wholeDaysBetween(oldestLinkMs, nowMs),
    });
  }

  return {
    rows,
    summary: {
      blocked: overviewMetrics.counts.blocked,
      overdueBlockers: overviewMetrics.counts.overdue,
      waiting7: overviewMetrics.counts.waiting,
    },
    now: overviewRaw.now,
    staleCount,
  };
}
