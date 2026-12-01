/**
 * Pure selector functions for the Dependencies table view.
 * No Trello API calls so the exact same logic works on stub data and real data.
 */

export function filterDependencies(rows, { search = '', boardId = 'all', listId = 'all', type = 'all', status = 'all' } = {}) {
  const normalizedSearch = search.trim().toLowerCase();

  return rows.filter((row) => {
    if (boardId && boardId !== 'all' && row.card.boardId !== boardId) {
      return false;
    }
    if (listId && listId !== 'all' && row.card.listName !== listId) {
      return false;
    }
    if (type && type !== 'all' && row.type !== type) {
      return false;
    }
    if (status && status !== 'all' && row.status !== status) {
      return false;
    }
    if (normalizedSearch) {
      const cardMatch = row.card.title.toLowerCase().includes(normalizedSearch);
      const relatedMatch = row.related.title.toLowerCase().includes(normalizedSearch);
      if (!cardMatch && !relatedMatch) {
        return false;
      }
    }
    return true;
  });
}

export function sortDependencies(rows, { sortKey = null, sortDir = 'none' } = {}) {
  if (!sortKey || sortDir === 'none') {
    return [...rows];
  }

  const dir = sortDir === 'desc' ? -1 : 1;

  return [...rows].sort((a, b) => {
    if (sortKey === 'waitingDays') {
      const aVal = a.waitingDays;
      const bVal = b.waitingDays;
      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return 1; // nulls last in both directions
      if (bVal == null) return -1;
      return (aVal - bVal) * dir;
    }

    const aStr = sortKey === 'card' ? a.card.title : a.related.title;
    const bStr = sortKey === 'card' ? b.card.title : b.related.title;
    return aStr.localeCompare(bStr, undefined, { sensitivity: 'base' }) * dir;
  });
}

export function paginateDependencies(rows, { page = 1, pageSize = 5 } = {}) {
  const safePageSize = Math.max(1, pageSize);
  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * safePageSize;

  return {
    items: rows.slice(startIndex, startIndex + safePageSize),
    total,
    page: safePage,
    pageSize: safePageSize,
  };
}

export function queryDependenciesSelector(allRows, params = {}) {
  const filtered = filterDependencies(allRows, params);
  const sorted = sortDependencies(filtered, params);
  return paginateDependencies(sorted, params);
}
