const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Pure selector functions for the Overview (Dependency Health) screen.
 *
 * Definitions:
 * - blocked: incomplete card with at least one incomplete blocker (!blocker.dueComplete).
 * - ready: incomplete card that has dependencies and all of them are complete (blocker.dueComplete).
 * - overdue blocker: blocker card past due (due < now) and not dueComplete.
 * - waiting 7+: blocked card whose oldest unresolved blocker link is 7+ days old.
 *
 * TODO: Trello has no "blocked since" field, so real createdAt must come from our own storage later.
 */

function toTimestamp(isoString) {
  if (!isoString) return null;
  const ms = Date.parse(isoString);
  return Number.isNaN(ms) ? null : ms;
}

function wholeDaysBetween(earlierMs, laterMs) {
  if (earlierMs == null || laterMs == null || laterMs <= earlierMs) return 0;
  return Math.floor((laterMs - earlierMs) / DAY_MS);
}

/**
 * Maps a needs-attention item to its severity tone and icon using config thresholds.
 */
export function getAttentionSeverity(item, thresholds) {
  if (item.isOverdue) {
    return { tone: 'danger', icon: 'alertTriangle' };
  }
  if (item.waitingDays >= thresholds.warningWaitingDays) {
    return { tone: 'warning', icon: 'alertTriangle' };
  }
  return { tone: 'accent', icon: 'hourglass' };
}

/**
 * Computes Overview stat counts and ranked needs-attention rows from raw board data.
 */
export function selectOverviewMetrics(rawData, thresholds) {
  const cards = rawData?.cards ?? [];
  const links = rawData?.links ?? [];
  const nowMs = toTimestamp(rawData?.now) ?? Date.now();

  const cardById = new Map(cards.map((card) => [card.id, card]));
  const incomingLinksByBlockedId = new Map();
  const outgoingLinksByBlockerId = new Map();

  for (const link of links) {
    if (!cardById.has(link.blockerId) || !cardById.has(link.blockedId)) {
      continue;
    }

    if (!incomingLinksByBlockedId.has(link.blockedId)) {
      incomingLinksByBlockedId.set(link.blockedId, []);
    }
    incomingLinksByBlockedId.get(link.blockedId).push(link);

    if (!outgoingLinksByBlockerId.has(link.blockerId)) {
      outgoingLinksByBlockerId.set(link.blockerId, []);
    }
    outgoingLinksByBlockerId.get(link.blockerId).push(link);
  }

  let blockedCount = 0;
  let readyCount = 0;
  let waitingCount = 0;

  for (const card of cards) {
    if (card.dueComplete) continue;

    const incoming = incomingLinksByBlockedId.get(card.id);
    if (!incoming || incoming.length === 0) continue;

    const unresolvedLinks = incoming.filter((link) => {
      const blocker = cardById.get(link.blockerId);
      return blocker && !blocker.dueComplete;
    });

    if (unresolvedLinks.length > 0) {
      blockedCount += 1;

      const oldestCreatedAtMs = unresolvedLinks.reduce((oldest, link) => {
        const createdMs = toTimestamp(link.createdAt);
        if (createdMs == null) return oldest;
        return oldest == null ? createdMs : Math.min(oldest, createdMs);
      }, null);

      if (wholeDaysBetween(oldestCreatedAtMs, nowMs) >= thresholds.waitingDaysMin) {
        waitingCount += 1;
      }
    } else {
      readyCount += 1;
    }
  }

  let overdueBlockersCount = 0;
  const allAttentionItems = [];

  for (const [blockerId, outgoing] of outgoingLinksByBlockerId.entries()) {
    const blocker = cardById.get(blockerId);
    if (!blocker || blocker.dueComplete) continue;

    const dueMs = toTimestamp(blocker.due);
    const isOverdue = dueMs != null && dueMs < nowMs;
    if (isOverdue) {
      overdueBlockersCount += 1;
    }

    // Only blockers currently holding back incomplete cards need active attention.
    const activeBlockedIds = new Set();
    let oldestActiveLinkMs = null;

    for (const link of outgoing) {
      const blockedCard = cardById.get(link.blockedId);
      if (!blockedCard || blockedCard.dueComplete) continue;

      activeBlockedIds.add(blockedCard.id);
      const createdMs = toTimestamp(link.createdAt);
      if (createdMs != null) {
        oldestActiveLinkMs =
          oldestActiveLinkMs == null ? createdMs : Math.min(oldestActiveLinkMs, createdMs);
      }
    }

    const blockingCount = activeBlockedIds.size;
    if (blockingCount === 0) continue;

    const waitingDays = wholeDaysBetween(oldestActiveLinkMs, nowMs);
    if (!isOverdue && waitingDays < thresholds.waitingDaysMin) {
      continue;
    }

    const item = {
      cardId: blocker.id,
      title: blocker.title,
      due: blocker.due,
      isOverdue,
      blockingCount,
      waitingDays,
    };

    allAttentionItems.push({
      ...item,
      ...getAttentionSeverity(item, thresholds),
    });
  }

  // Rank: overdue first, then blocking count desc, then waiting days desc
  allAttentionItems.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    if (a.blockingCount !== b.blockingCount) return b.blockingCount - a.blockingCount;
    return b.waitingDays - a.waitingDays;
  });

  return {
    hasDependencies: links.length > 0,
    counts: {
      blocked: blockedCount,
      ready: readyCount,
      overdue: overdueBlockersCount,
      waiting: waitingCount,
    },
    needsAttentionCount: allAttentionItems.length,
    needsAttentionItems: allAttentionItems.slice(0, thresholds.maxNeedsAttention),
  };
}
