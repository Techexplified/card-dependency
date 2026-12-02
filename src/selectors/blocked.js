/**
 * Pure selector functions for the Blocked Cards – Action Center view.
 * No Trello API calls so the same logic works on stub data and real board data.
 */

function toTimestamp(isoString) {
  if (!isoString) return null;
  const ms = Date.parse(isoString);
  return Number.isNaN(ms) ? null : ms;
}

export function isCardOverdue(card, nowIso) {
  if (!card || card.dueComplete) return false;
  const dueMs = toTimestamp(card.due);
  const nowMs = toTimestamp(nowIso) ?? Date.now();
  return dueMs != null && dueMs < nowMs;
}

export function getBlockedWaitingTone(waitingDays, thresholds) {
  if (waitingDays == null) return 'neutral';
  if (waitingDays >= thresholds.dangerMinDays) return 'danger';
  if (waitingDays >= thresholds.warningMinDays) return 'warning';
  return 'neutral';
}

/**
 * Computes summary tile counts from the FULL unfiltered blocked-cards dataset.
 * - blocked: total blocked card rows
 * - overdueBlockers: distinct blocker cards across all rows that are past due and not dueComplete
 * - waiting7: rows with waitingDays >= 7
 */
export function selectBlockedSummary(allRows, nowIso) {
  const nowMs = toTimestamp(nowIso) ?? Date.now();
  const overdueBlockerIds = new Set();
  let waiting7 = 0;

  for (const row of allRows) {
    if (row.waitingDays != null && row.waitingDays >= 7) {
      waiting7 += 1;
    }

    for (const blocker of row.blockedBy ?? []) {
      if (blocker.dueComplete) continue;
      const dueMs = toTimestamp(blocker.due);
      if (dueMs != null && dueMs < nowMs) {
        overdueBlockerIds.add(blocker.id);
      }
    }
  }

  return {
    blocked: allRows.length,
    overdueBlockers: overdueBlockerIds.size,
    waiting7,
  };
}

export function filterBlockedCards(
  rows,
  { search = '', waitingMin = 'all', listId = 'all', assigneeId = 'all' } = {}
) {
  const normalizedSearch = search.trim().toLowerCase();
  const minDays =
    waitingMin && waitingMin !== 'all' ? Number(waitingMin) : null;

  return rows.filter((row) => {
    if (minDays != null && !Number.isNaN(minDays)) {
      if (row.waitingDays == null || row.waitingDays < minDays) {
        return false;
      }
    }
    if (listId && listId !== 'all' && row.card.listName !== listId) {
      return false;
    }
    if (
      assigneeId &&
      assigneeId !== 'all' &&
      !(row.card.memberIds ?? []).includes(assigneeId)
    ) {
      return false;
    }
    if (normalizedSearch && !row.card.title.toLowerCase().includes(normalizedSearch)) {
      return false;
    }
    return true;
  });
}

export function sortBlockedCards(rows, { sortKey = null, sortDir = 'none' } = {}) {
  if (!sortKey || sortDir === 'none') {
    return [...rows];
  }

  const dir = sortDir === 'desc' ? -1 : 1;

  return [...rows].sort((a, b) => {
    if (sortKey === 'card') {
      return a.card.title.localeCompare(b.card.title, undefined, { sensitivity: 'base' }) * dir;
    }

    if (sortKey === 'blockedBy') {
      return ((a.blockedBy?.length ?? 0) - (b.blockedBy?.length ?? 0)) * dir;
    }

    if (sortKey === 'waitingDays') {
      const aVal = a.waitingDays;
      const bVal = b.waitingDays;
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1; // nulls last in both directions
      if (bVal == null) return -1;
      return (aVal - bVal) * dir;
    }

    if (sortKey === 'due') {
      const aDue = toTimestamp(a.card.due);
      const bDue = toTimestamp(b.card.due);
      if (aDue == null && bDue == null) return 0;
      if (aDue == null) return 1; // nulls last in both directions
      if (bDue == null) return -1;
      return (aDue - bDue) * dir;
    }

    return 0;
  });
}

export function queryBlockedCardsSelector(allRows, params = {}, nowIso) {
  const summary = selectBlockedSummary(allRows, nowIso);
  const filtered = filterBlockedCards(allRows, params);
  const sorted = sortBlockedCards(filtered, params);
  return {
    items: sorted,
    summary,
    now: nowIso,
  };
}
