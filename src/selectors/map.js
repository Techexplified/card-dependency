import {
  isComplete,
  partitionLinksBySnapshot,
  wholeDaysBetween,
} from './boardBuilders.js';

/**
 * Pure selector functions for the Dependency Map view.
 *
 * Link & blocker status definitions:
 * - resolved: blocker card is complete (`isComplete(blockerCard)` is true: `dueComplete` or in a Done list).
 * - overdue: blocker card is not complete and its due date (`due`) is strictly before `now`.
 * - waiting: blocker card is not complete and not overdue.
 *
 * For dependent links (`selected -> dependent`), the blocker of that link is the selected card,
 * so the link's status uses those same rules with `selected` as the blocker.
 * Stale links (where either endpoint card is missing from the board snapshot) are excluded.
 */

function toNowMs(now) {
  if (typeof now === 'number' && Number.isFinite(now)) {
    return now;
  }
  const parsed = Date.parse(now);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function getLinkState(blockerCard, link, nowMs, config) {
  if (isComplete(blockerCard, config)) {
    return { status: 'resolved' };
  }

  const waitingDays = wholeDaysBetween(link?.createdAt, nowMs);
  const dueMs = blockerCard?.due ? Date.parse(blockerCard.due) : NaN;
  if (!Number.isNaN(dueMs) && dueMs < nowMs) {
    return {
      status: 'overdue',
      overdueDays: wholeDaysBetween(dueMs, nowMs),
      waitingDays,
    };
  }

  return {
    status: 'waiting',
    waitingDays,
  };
}

const STATUS_PRIORITY = {
  overdue: 0,
  waiting: 1,
  resolved: 2,
};

/**
 * Builds the 1-hop incoming (blockers) and outgoing (dependents) neighborhood for `cardId`.
 */
export function buildNeighborhood(cardId, snapshot, links, now, config = {}) {
  const nowMs = toNowMs(now);
  const { cardById, validLinks } = partitionLinksBySnapshot(snapshot, links);

  const selectedCard = cardId ? cardById.get(cardId) ?? null : null;
  if (!selectedCard) {
    return {
      selected: null,
      blockers: [],
      dependents: [],
    };
  }

  const blockers = [];
  const dependents = [];

  for (const link of validLinks) {
    const linkId = link.id || `${link.blockerId}:${link.blockedId}`;

    if (link.blockedId === cardId) {
      const blockerCard = cardById.get(link.blockerId);
      const state = getLinkState(blockerCard, link, nowMs, config);
      blockers.push({
        card: blockerCard,
        ...state,
        linkId,
      });
    }

    if (link.blockerId === cardId) {
      const dependentCard = cardById.get(link.blockedId);
      const state = getLinkState(selectedCard, link, nowMs, config);
      const item = {
        card: dependentCard,
        status: state.status,
        linkId,
      };
      if (state.overdueDays != null) {
        item.overdueDays = state.overdueDays;
      }
      if (state.waitingDays != null) {
        item.waitingDays = state.waitingDays;
      }
      dependents.push(item);
    }
  }

  blockers.sort((a, b) => {
    const prioDiff =
      (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9);
    if (prioDiff !== 0) return prioDiff;
    if (a.status === 'overdue' && b.status === 'overdue') {
      return (b.overdueDays ?? 0) - (a.overdueDays ?? 0);
    }
    if (a.status === 'waiting' && b.status === 'waiting') {
      return (b.waitingDays ?? 0) - (a.waitingDays ?? 0);
    }
    return 0;
  });

  let badge = 'list';
  if (blockers.length > 0) {
    const hasUnresolved = blockers.some((blocker) => blocker.status !== 'resolved');
    badge = hasUnresolved ? 'blocked' : 'ready';
  }

  return {
    selected: {
      card: selectedCard,
      badge,
    },
    blockers,
    dependents,
  };
}

/**
 * Selects the default center card for the Dependency Map:
 * the card blocking the most unresolved links, with ties broken by oldest waiting
 * (earliest link createdAt timestamp). Returns null when there are no valid links.
 */
export function selectDefaultMapCardId(snapshot, links, now, config = {}) {
  void now;
  const { cardById, validLinks } = partitionLinksBySnapshot(snapshot, links);
  if (validLinks.length === 0) {
    return null;
  }

  function pickTopBlocker(candidateLinks) {
    const statsByBlocker = new Map();
    for (const link of candidateLinks) {
      const current = statsByBlocker.get(link.blockerId) ?? {
        cardId: link.blockerId,
        count: 0,
        oldestCreatedMs: Infinity,
      };
      current.count += 1;
      const createdMs = link.createdAt ? Date.parse(link.createdAt) : NaN;
      if (!Number.isNaN(createdMs)) {
        current.oldestCreatedMs = Math.min(current.oldestCreatedMs, createdMs);
      }
      statsByBlocker.set(link.blockerId, current);
    }

    let best = null;
    for (const candidate of statsByBlocker.values()) {
      if (!best) {
        best = candidate;
        continue;
      }
      if (candidate.count !== best.count) {
        if (candidate.count > best.count) {
          best = candidate;
        }
        continue;
      }
      if (candidate.oldestCreatedMs < best.oldestCreatedMs) {
        best = candidate;
      }
    }
    return best?.cardId ?? null;
  }

  const unresolvedLinks = validLinks.filter((link) => {
    const blocker = cardById.get(link.blockerId);
    return blocker && !isComplete(blocker, config);
  });

  if (unresolvedLinks.length > 0) {
    return pickTopBlocker(unresolvedLinks);
  }

  // Fallback when all links on the board are resolved.
  return pickTopBlocker(validLinks);
}
