import { createIconSpan } from './icons.js';

/**
 * Builds skeleton rows for initial table loading states.
 */
export function buildTableSkeleton(rowCount = 5) {
  const wrap = document.createElement('div');
  wrap.className = 'deps-table-scroll';

  const list = document.createElement('div');
  list.className = 'deps-skeleton-list';
  for (let i = 0; i < rowCount; i += 1) {
    const row = document.createElement('div');
    row.className = 'deps-skeleton-row';
    row.setAttribute('aria-hidden', 'true');
    list.appendChild(row);
  }
  wrap.appendChild(list);
  return wrap;
}

/**
 * Updates select-all checkbox checked/indeterminate/disabled state for the visible rows.
 */
export function syncHeaderCheckboxState(headerCheckbox, visibleIds, selectedIds) {
  if (!headerCheckbox) return;
  if (visibleIds.length === 0) {
    headerCheckbox.checked = false;
    headerCheckbox.indeterminate = false;
    headerCheckbox.disabled = true;
    return;
  }

  headerCheckbox.disabled = false;
  const selectedCount = visibleIds.filter((id) => selectedIds.has(id)).length;
  headerCheckbox.checked = selectedCount === visibleIds.length;
  headerCheckbox.indeterminate = selectedCount > 0 && selectedCount < visibleIds.length;
}

/**
 * Builds a reusable semantic table shell with sortable columns and row selection.
 */
export function buildTableShell({
  columns,
  rows,
  sort,
  selectedIds,
  selectAllLabel,
  getRowId,
  getRowSelectLabel,
  onSort,
  onSelectionChange,
  renderCell,
  isUpdating = false,
  tableClassName = 'deps-table',
}) {
  const scrollWrap = document.createElement('div');
  scrollWrap.className = isUpdating
    ? 'deps-table-scroll is-updating'
    : 'deps-table-scroll';

  const table = document.createElement('table');
  table.className = tableClassName;

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');

  let headerCheckbox = null;
  const rowCheckboxes = [];
  const visibleIds = rows.map(getRowId);

  for (const col of columns) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.className = `col-${col.id}`;
    if (col.width) {
      th.style.width = col.width;
    }

    if (col.kind === 'select') {
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'table-checkbox';
      cb.setAttribute('aria-label', selectAllLabel);
      headerCheckbox = cb;

      cb.addEventListener('change', () => {
        const checkAll = cb.checked;
        for (const rowId of visibleIds) {
          if (checkAll) {
            selectedIds.add(rowId);
          } else {
            selectedIds.delete(rowId);
          }
        }
        for (const rowCb of rowCheckboxes) {
          rowCb.checked = checkAll;
        }
        syncHeaderCheckboxState(cb, visibleIds, selectedIds);
        if (onSelectionChange) {
          onSelectionChange();
        }
      });

      th.appendChild(cb);
    } else if (col.sortable) {
      const isCurrentSort = sort.key === col.sortKey && sort.dir !== 'none';
      const ariaSort = !isCurrentSort
        ? 'none'
        : sort.dir === 'asc'
          ? 'ascending'
          : 'descending';
      th.setAttribute('aria-sort', ariaSort);

      const sortBtn = document.createElement('button');
      sortBtn.type = 'button';
      sortBtn.className = isCurrentSort ? 'th-sort-btn is-sorted' : 'th-sort-btn';

      const labelSpan = document.createElement('span');
      labelSpan.textContent = col.label;
      sortBtn.appendChild(labelSpan);

      const iconKey = !isCurrentSort
        ? 'sort'
        : sort.dir === 'asc'
          ? 'sortAsc'
          : 'sortDesc';
      sortBtn.appendChild(createIconSpan(iconKey, 'sort-icon'));

      sortBtn.addEventListener('click', () => {
        onSort(col.sortKey);
      });

      th.appendChild(sortBtn);
    } else if (col.srLabel) {
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = col.srLabel;
      th.appendChild(sr);
    } else {
      th.textContent = col.label;
    }

    headerRow.appendChild(th);
  }

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');

  for (const row of rows) {
    const rowId = getRowId(row);
    const tr = document.createElement('tr');
    tr.className = 'deps-row';

    for (const col of columns) {
      const td = document.createElement('td');
      td.className = `col-${col.id}`;

      if (col.kind === 'select') {
        const rowCb = document.createElement('input');
        rowCb.type = 'checkbox';
        rowCb.className = 'table-checkbox';
        rowCb.checked = selectedIds.has(rowId);
        rowCb.setAttribute('aria-label', getRowSelectLabel(row));
        rowCb.addEventListener('change', () => {
          if (rowCb.checked) {
            selectedIds.add(rowId);
          } else {
            selectedIds.delete(rowId);
          }
          syncHeaderCheckboxState(headerCheckbox, visibleIds, selectedIds);
          if (onSelectionChange) {
            onSelectionChange();
          }
        });
        rowCheckboxes.push(rowCb);
        td.appendChild(rowCb);
      } else {
        renderCell(td, col, row);
      }

      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  }

  syncHeaderCheckboxState(headerCheckbox, visibleIds, selectedIds);

  table.appendChild(tbody);
  scrollWrap.appendChild(table);
  return scrollWrap;
}
