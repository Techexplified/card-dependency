import {
  DEPENDENCIES_COPY,
  DEPENDENCY_COLUMNS,
  DEPENDENCY_FILTERS,
  DEPENDENCY_PAGE_SIZE,
  DEPENDENCY_STATUS_MAP,
  DEPENDENCY_TYPE_LABELS,
  MULTI_BOARD,
  SEARCH_DEBOUNCE_MS,
} from '../config/dependencies.js';
import {
  getDependencyFilterOptions,
  openCard,
  queryDependencies,
} from '../data/dataSource.js';
import { pluralize } from '../utils/formatters.js';
import { openDialog } from './dialog.js';
import { createIconSpan } from './icons.js';

export function getPaginationTokens(currentPage, totalPages) {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const tokens = [1];
  let windowStart = Math.max(2, currentPage - 1);
  let windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (currentPage <= 3) {
    windowStart = 2;
    windowEnd = 4;
  } else if (currentPage >= totalPages - 2) {
    windowStart = totalPages - 3;
    windowEnd = totalPages - 1;
  }

  if (windowStart > 2) {
    tokens.push('ellipsis');
  }
  for (let p = windowStart; p <= windowEnd; p += 1) {
    tokens.push(p);
  }
  if (windowEnd < totalPages - 1) {
    tokens.push('ellipsis');
  }
  tokens.push(totalPages);

  return tokens;
}

export function formatShowingText(page, pageSize, total) {
  if (total <= 0) {
    return 'Showing 0 dependencies';
  }
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const noun = total === 1 ? 'dependency' : 'dependencies';
  return `Showing ${start}–${end} of ${total} ${noun}`;
}

export function createDependenciesView({ announce }) {
  const store = {
    search: '',
    filters: {
      boardId: 'all',
      listId: 'all',
      type: 'all',
      status: 'all',
    },
    sort: {
      key: null,
      dir: 'none', // 'none' | 'asc' | 'desc'
    },
    page: 1,
    pageSize: DEPENDENCY_PAGE_SIZE,
    total: 0,
    items: [],
    filterOptions: {
      boards: [],
      lists: [],
    },
    selectedIds: new Set(),
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'filteredEmpty' | 'error'
    isUpdating: false,
    hasLoadedOnce: false,
    optionsLoaded: false,
    errorMessage: '',
    requestId: 0,
  };

  let debounceTimer = null;
  let rootEl = null;
  let searchInputEl = null;
  let filterSelectEls = new Map();
  let bodySlotEl = null;
  let footerSlotEl = null;

  function hasActiveFilters() {
    return (
      store.search.trim() !== '' ||
      store.filters.boardId !== 'all' ||
      store.filters.listId !== 'all' ||
      store.filters.type !== 'all' ||
      store.filters.status !== 'all'
    );
  }

  function getAnnouncement() {
    if (store.status === 'loading') return DEPENDENCIES_COPY.loadingAnnouncement;
    if (store.status === 'error') return DEPENDENCIES_COPY.errorAnnouncement;
    if (store.status === 'empty') return DEPENDENCIES_COPY.emptyAnnouncement;
    if (store.status === 'filteredEmpty') return DEPENDENCIES_COPY.filteredEmptyAnnouncement;
    return formatShowingText(store.page, store.pageSize, store.total);
  }

  function syncToolbarControls() {
    if (searchInputEl && searchInputEl.value !== store.search) {
      searchInputEl.value = store.search;
    }

    for (const filterDef of DEPENDENCY_FILTERS) {
      if (filterDef.requiresMultiBoard && !MULTI_BOARD) continue;
      const selectEl = filterSelectEls.get(filterDef.id);
      if (!selectEl) continue;

      const dynamicOptions =
        filterDef.source === 'boards'
          ? store.filterOptions.boards
          : filterDef.source === 'lists'
            ? store.filterOptions.lists
            : filterDef.options ?? [];

      const currentValue = store.filters[filterDef.id] ?? 'all';
      selectEl.replaceChildren();

      const allOption = document.createElement('option');
      allOption.value = 'all';
      allOption.textContent = `${filterDef.label}: ${DEPENDENCIES_COPY.allOptionLabel}`;
      selectEl.appendChild(allOption);

      for (const opt of dynamicOptions) {
        const optionEl = document.createElement('option');
        optionEl.value = opt.id;
        optionEl.textContent = `${filterDef.label}: ${opt.name ?? opt.label}`;
        selectEl.appendChild(optionEl);
      }

      const validOption = Array.from(selectEl.options).some((opt) => opt.value === currentValue);
      selectEl.value = validOption ? currentValue : 'all';
    }
  }

  function buildHeader() {
    const header = document.createElement('div');
    header.className = 'deps-header';

    const titleGroup = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.className = 'page-title';
    h2.textContent = DEPENDENCIES_COPY.title;

    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle';
    subtitle.textContent = DEPENDENCIES_COPY.subtitle;

    titleGroup.appendChild(h2);
    titleGroup.appendChild(subtitle);
    header.appendChild(titleGroup);

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'primary-action-btn';
    addBtn.appendChild(createIconSpan('plus', 'btn-icon'));

    const label = document.createElement('span');
    label.textContent = DEPENDENCIES_COPY.addButtonLabel;
    addBtn.appendChild(label);

    addBtn.addEventListener('click', () => {
      openDialog({
        title: DEPENDENCIES_COPY.dialogTitle,
        message: DEPENDENCIES_COPY.dialogMessage,
        closeLabel: DEPENDENCIES_COPY.dialogCloseLabel,
        triggerEl: addBtn,
      });
    });

    header.appendChild(addBtn);
    return header;
  }

  function buildToolbar() {
    const toolbar = document.createElement('div');
    toolbar.className = 'deps-toolbar';

    const searchWrap = document.createElement('div');
    searchWrap.className = 'search-input-wrap';
    searchWrap.appendChild(createIconSpan('search', 'search-icon'));

    const input = document.createElement('input');
    input.type = 'search';
    input.className = 'search-input';
    input.placeholder = DEPENDENCIES_COPY.searchPlaceholder;
    input.setAttribute('aria-label', DEPENDENCIES_COPY.searchAriaLabel);
    input.value = store.search;

    input.addEventListener('input', () => {
      const nextValue = input.value;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        store.search = nextValue;
        store.page = 1;
        fetchDependencies();
      }, SEARCH_DEBOUNCE_MS);
    });

    searchInputEl = input;
    searchWrap.appendChild(input);
    toolbar.appendChild(searchWrap);

    const filtersGroup = document.createElement('div');
    filtersGroup.className = 'deps-filters';
    filterSelectEls = new Map();

    for (const filterDef of DEPENDENCY_FILTERS) {
      if (filterDef.requiresMultiBoard && !MULTI_BOARD) continue;

      const control = document.createElement('div');
      control.className = 'filter-control';

      const select = document.createElement('select');
      select.className = 'filter-select';
      select.setAttribute('aria-label', filterDef.label);

      select.addEventListener('change', () => {
        store.filters[filterDef.id] = select.value;
        store.page = 1;
        fetchDependencies();
      });

      filterSelectEls.set(filterDef.id, select);
      control.appendChild(select);
      control.appendChild(createIconSpan('chevronDown', 'filter-chevron'));
      filtersGroup.appendChild(control);
    }

    toolbar.appendChild(filtersGroup);
    syncToolbarControls();
    return toolbar;
  }

  function cycleSort(sortKey) {
    if (store.sort.key !== sortKey) {
      store.sort = { key: sortKey, dir: 'asc' };
    } else if (store.sort.dir === 'asc') {
      store.sort = { key: sortKey, dir: 'desc' };
    } else if (store.sort.dir === 'desc') {
      store.sort = { key: null, dir: 'none' };
    } else {
      store.sort = { key: sortKey, dir: 'asc' };
    }
    store.page = 1;
    fetchDependencies();
  }

  function updateHeaderCheckboxState(headerCheckbox) {
    const visibleIds = store.items.map((item) => item.id);
    if (visibleIds.length === 0) {
      headerCheckbox.checked = false;
      headerCheckbox.indeterminate = false;
      headerCheckbox.disabled = true;
      return;
    }

    headerCheckbox.disabled = false;
    const selectedCount = visibleIds.filter((id) => store.selectedIds.has(id)).length;
    headerCheckbox.checked = selectedCount === visibleIds.length;
    headerCheckbox.indeterminate = selectedCount > 0 && selectedCount < visibleIds.length;
  }

  function buildSkeletonTable() {
    const wrap = document.createElement('div');
    wrap.className = 'deps-table-scroll';

    const list = document.createElement('div');
    list.className = 'deps-skeleton-list';
    for (let i = 0; i < store.pageSize; i += 1) {
      const row = document.createElement('div');
      row.className = 'deps-skeleton-row';
      row.setAttribute('aria-hidden', 'true');
      list.appendChild(row);
    }
    wrap.appendChild(list);
    return wrap;
  }

  function buildStatePanel({ icon, isError = false, title, description, actionLabel, onAction }) {
    const panel = document.createElement('section');
    panel.className = 'state-panel';

    const iconWrap = createIconSpan(
      icon,
      isError ? 'state-icon state-icon-error' : 'state-icon'
    );
    panel.appendChild(iconWrap);

    const heading = document.createElement('h3');
    heading.className = 'state-title';
    heading.textContent = title;
    panel.appendChild(heading);

    const desc = document.createElement('p');
    desc.className = 'state-description';
    desc.textContent = description;
    panel.appendChild(desc);

    if (actionLabel && onAction) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'retry-btn';
      btn.textContent = actionLabel;
      btn.addEventListener('click', onAction);
      panel.appendChild(btn);
    }

    return panel;
  }

  function buildTable() {
    const scrollWrap = document.createElement('div');
    scrollWrap.className = store.isUpdating
      ? 'deps-table-scroll is-updating'
      : 'deps-table-scroll';

    // TODO: Add bulk actions bar here when bulk operations (e.g. remove/resolve) are implemented.

    const table = document.createElement('table');
    table.className = 'deps-table';

    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');

    let headerCheckbox = null;
    const rowCheckboxes = [];

    for (const col of DEPENDENCY_COLUMNS) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.className = `col-${col.id}`;

      if (col.kind === 'select') {
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'table-checkbox';
        cb.setAttribute('aria-label', DEPENDENCIES_COPY.selectAllLabel);
        headerCheckbox = cb;

        cb.addEventListener('change', () => {
          const checkAll = cb.checked;
          for (const item of store.items) {
            if (checkAll) {
              store.selectedIds.add(item.id);
            } else {
              store.selectedIds.delete(item.id);
            }
          }
          for (const rowCb of rowCheckboxes) {
            rowCb.checked = checkAll;
          }
          updateHeaderCheckboxState(cb);
        });

        th.appendChild(cb);
      } else if (col.sortable) {
        const isCurrentSort = store.sort.key === col.sortKey && store.sort.dir !== 'none';
        const ariaSort = !isCurrentSort
          ? 'none'
          : store.sort.dir === 'asc'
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
          : store.sort.dir === 'asc'
            ? 'sortAsc'
            : 'sortDesc';
        sortBtn.appendChild(createIconSpan(iconKey, 'sort-icon'));

        sortBtn.addEventListener('click', () => {
          cycleSort(col.sortKey);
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

    for (const row of store.items) {
      const tr = document.createElement('tr');
      tr.className = 'deps-row';

      // 1. Checkbox
      const selectTd = document.createElement('td');
      selectTd.className = 'col-select';
      const rowCb = document.createElement('input');
      rowCb.type = 'checkbox';
      rowCb.className = 'table-checkbox';
      rowCb.checked = store.selectedIds.has(row.id);
      rowCb.setAttribute(
        'aria-label',
        `${DEPENDENCIES_COPY.selectRowPrefix} ${row.card.title}`
      );
      rowCb.addEventListener('change', () => {
        if (rowCb.checked) {
          store.selectedIds.add(row.id);
        } else {
          store.selectedIds.delete(row.id);
        }
        if (headerCheckbox) {
          updateHeaderCheckboxState(headerCheckbox);
        }
      });
      rowCheckboxes.push(rowCb);
      selectTd.appendChild(rowCb);
      tr.appendChild(selectTd);

      // 2. Card
      const cardTd = document.createElement('td');
      cardTd.className = 'col-card';
      const cardCell = document.createElement('div');
      cardCell.className = 'card-cell';
      cardCell.appendChild(createIconSpan('card', 'card-cell-icon'));

      const cardText = document.createElement('div');
      cardText.className = 'card-cell-text';

      const cardTitle = document.createElement('div');
      cardTitle.className = 'card-cell-title';
      cardTitle.textContent = row.card.title;

      const cardMeta = document.createElement('div');
      cardMeta.className = 'card-cell-meta';
      cardMeta.textContent = MULTI_BOARD
        ? `${row.card.boardName}  •  ${row.card.listName}`
        : row.card.listName;

      cardText.appendChild(cardTitle);
      cardText.appendChild(cardMeta);
      cardCell.appendChild(cardText);
      cardTd.appendChild(cardCell);
      tr.appendChild(cardTd);

      // 3. Dependency Type
      const typeTd = document.createElement('td');
      typeTd.className = 'col-type';
      const typeMeta = DEPENDENCY_TYPE_LABELS[row.type] ?? {
        label: row.type,
        tone: 'purple',
      };
      const typePill = document.createElement('span');
      typePill.className = `type-pill type-pill-${typeMeta.tone}`;
      typePill.textContent = typeMeta.label;
      typeTd.appendChild(typePill);
      tr.appendChild(typeTd);

      // 4. Arrow
      const arrowTd = document.createElement('td');
      arrowTd.className = 'col-arrow';
      const arrowGlyph = document.createElement('span');
      arrowGlyph.className = 'arrow-glyph';
      arrowGlyph.setAttribute('aria-hidden', 'true');
      arrowGlyph.textContent = '→';
      arrowTd.appendChild(arrowGlyph);
      tr.appendChild(arrowTd);

      // 5. Related Card
      const relatedTd = document.createElement('td');
      relatedTd.className = 'col-related';
      const relatedTitle = document.createElement('div');
      relatedTitle.className = 'related-card-title';
      relatedTitle.textContent = row.related.title;
      relatedTd.appendChild(relatedTitle);
      tr.appendChild(relatedTd);

      // 6. Status
      const statusTd = document.createElement('td');
      statusTd.className = 'col-status';
      const statusMeta = DEPENDENCY_STATUS_MAP[row.status] ?? {
        label: row.status,
        icon: null,
        tone: 'info',
      };
      const statusPill = document.createElement('span');
      statusPill.className = `status-pill status-pill-${statusMeta.tone}`;
      if (statusMeta.icon) {
        statusPill.appendChild(createIconSpan(statusMeta.icon, 'status-pill-icon'));
      }
      const statusLabel = document.createElement('span');
      statusLabel.textContent = statusMeta.label;
      statusPill.appendChild(statusLabel);
      statusTd.appendChild(statusPill);
      tr.appendChild(statusTd);

      // 7. Waiting For
      const waitingTd = document.createElement('td');
      waitingTd.className = 'col-waitingFor';
      const waitingSpan = document.createElement('span');
      waitingSpan.className =
        row.waitingDays == null ? 'waiting-text waiting-muted' : 'waiting-text';
      waitingSpan.textContent =
        row.waitingDays == null ? '–' : pluralize(row.waitingDays, 'day');
      waitingTd.appendChild(waitingSpan);
      tr.appendChild(waitingTd);

      // 8. Action chevron
      const actionTd = document.createElement('td');
      actionTd.className = 'col-action';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'row-open-btn';
      openBtn.setAttribute(
        'aria-label',
        `${DEPENDENCIES_COPY.openCardPrefix} ${row.card.title}`
      );
      openBtn.appendChild(createIconSpan('chevronRight', 'row-open-icon'));
      openBtn.addEventListener('click', () => {
        openCard(row.card.id);
      });
      actionTd.appendChild(openBtn);
      tr.appendChild(actionTd);

      tbody.appendChild(tr);
    }

    if (headerCheckbox) {
      updateHeaderCheckboxState(headerCheckbox);
    }

    table.appendChild(tbody);
    scrollWrap.appendChild(table);
    return scrollWrap;
  }

  function buildFooter() {
    const footer = document.createElement('div');
    footer.className = 'deps-footer';

    const countEl = document.createElement('div');
    countEl.className = 'showing-text';
    countEl.textContent = formatShowingText(store.page, store.pageSize, store.total);
    footer.appendChild(countEl);

    const totalPages = Math.max(1, Math.ceil(store.total / store.pageSize));
    const nav = document.createElement('nav');
    nav.className = 'pagination-nav';
    nav.setAttribute('aria-label', DEPENDENCIES_COPY.paginationLabel);

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'page-btn page-arrow-btn';
    prevBtn.setAttribute('aria-label', DEPENDENCIES_COPY.previousPageLabel);
    prevBtn.appendChild(createIconSpan('chevronLeft', 'page-arrow-icon'));
    const prevDisabled = store.page <= 1 || store.status !== 'ready';
    prevBtn.disabled = prevDisabled;
    if (prevDisabled) {
      prevBtn.setAttribute('aria-disabled', 'true');
    } else {
      prevBtn.addEventListener('click', () => {
        store.page = Math.max(1, store.page - 1);
        fetchDependencies();
      });
    }
    nav.appendChild(prevBtn);

    if (store.total > 0) {
      const tokens = getPaginationTokens(store.page, totalPages);
      for (const token of tokens) {
        if (token === 'ellipsis') {
          const dots = document.createElement('span');
          dots.className = 'page-ellipsis';
          dots.setAttribute('aria-hidden', 'true');
          dots.textContent = '…';
          nav.appendChild(dots);
        } else {
          const pageBtn = document.createElement('button');
          pageBtn.type = 'button';
          pageBtn.className = token === store.page ? 'page-btn is-active' : 'page-btn';
          pageBtn.textContent = String(token);
          if (token === store.page) {
            pageBtn.setAttribute('aria-current', 'page');
          } else {
            pageBtn.addEventListener('click', () => {
              store.page = token;
              fetchDependencies();
            });
          }
          nav.appendChild(pageBtn);
        }
      }
    }

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'page-btn page-arrow-btn';
    nextBtn.setAttribute('aria-label', DEPENDENCIES_COPY.nextPageLabel);
    nextBtn.appendChild(createIconSpan('chevronRight', 'page-arrow-icon'));
    const nextDisabled = store.page >= totalPages || store.status !== 'ready';
    nextBtn.disabled = nextDisabled;
    if (nextDisabled) {
      nextBtn.setAttribute('aria-disabled', 'true');
    } else {
      nextBtn.addEventListener('click', () => {
        store.page = Math.min(totalPages, store.page + 1);
        fetchDependencies();
      });
    }
    nav.appendChild(nextBtn);

    footer.appendChild(nav);
    return footer;
  }

  function renderBodyAndFooter() {
    if (!bodySlotEl || !footerSlotEl) return;

    bodySlotEl.replaceChildren();
    footerSlotEl.replaceChildren();

    if (store.status === 'loading') {
      bodySlotEl.appendChild(buildSkeletonTable());
      footerSlotEl.appendChild(buildFooter());
      return;
    }

    if (store.status === 'error') {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'alertTriangle',
          isError: true,
          title: DEPENDENCIES_COPY.errorTitle,
          description: store.errorMessage || DEPENDENCIES_COPY.errorFallback,
          actionLabel: DEPENDENCIES_COPY.retryLabel,
          onAction: () => {
            store.hasLoadedOnce = false;
            fetchDependencies();
          },
        })
      );
      return;
    }

    if (store.status === 'empty') {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'dependencies',
          title: DEPENDENCIES_COPY.emptyTitle,
          description: DEPENDENCIES_COPY.emptyDescription,
        })
      );
      footerSlotEl.appendChild(buildFooter());
      return;
    }

    if (store.status === 'filteredEmpty') {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'search',
          title: DEPENDENCIES_COPY.filteredEmptyTitle,
          description: DEPENDENCIES_COPY.filteredEmptyDescription,
          actionLabel: DEPENDENCIES_COPY.clearFiltersLabel,
          onAction: () => {
            store.search = '';
            store.filters = {
              boardId: 'all',
              listId: 'all',
              type: 'all',
              status: 'all',
            };
            store.page = 1;
            syncToolbarControls();
            fetchDependencies();
          },
        })
      );
      footerSlotEl.appendChild(buildFooter());
      return;
    }

    bodySlotEl.appendChild(buildTable());
    footerSlotEl.appendChild(buildFooter());
  }

  async function fetchDependencies() {
    const reqId = store.requestId + 1;
    store.requestId = reqId;

    if (!store.hasLoadedOnce) {
      store.status = 'loading';
      store.isUpdating = false;
    } else {
      store.isUpdating = true;
    }
    store.errorMessage = '';
    renderBodyAndFooter();
    announce(getAnnouncement());

    try {
      const optionsPromise = store.optionsLoaded
        ? Promise.resolve(null)
        : getDependencyFilterOptions();

      const queryPromise = queryDependencies({
        search: store.search,
        boardId: store.filters.boardId,
        listId: store.filters.listId,
        type: store.filters.type,
        status: store.filters.status,
        sortKey: store.sort.key,
        sortDir: store.sort.dir,
        page: store.page,
        pageSize: store.pageSize,
      });

      const [optionsResult, queryResult] = await Promise.all([optionsPromise, queryPromise]);

      if (reqId !== store.requestId) {
        return;
      }

      if (optionsResult) {
        if (optionsResult.error) {
          store.isUpdating = false;
          store.status = 'error';
          store.errorMessage = optionsResult.error;
          renderBodyAndFooter();
          announce(getAnnouncement());
          return;
        }
        store.filterOptions = {
          boards: optionsResult.boards ?? [],
          lists: optionsResult.lists ?? [],
        };
        store.optionsLoaded = true;
        syncToolbarControls();
      }

      if (queryResult?.error) {
        store.isUpdating = false;
        store.status = 'error';
        store.errorMessage = queryResult.error;
        renderBodyAndFooter();
        announce(getAnnouncement());
        return;
      }

      store.items = queryResult.items ?? [];
      store.total = queryResult.total ?? 0;
      store.page = queryResult.page ?? 1;
      store.pageSize = queryResult.pageSize ?? DEPENDENCY_PAGE_SIZE;
      store.hasLoadedOnce = true;
      store.isUpdating = false;

      if (store.total === 0) {
        store.status = hasActiveFilters() ? 'filteredEmpty' : 'empty';
      } else {
        store.status = 'ready';
      }
    } catch (err) {
      if (reqId !== store.requestId) {
        return;
      }
      store.isUpdating = false;
      store.status = 'error';
      store.errorMessage =
        err instanceof Error && err.message ? err.message : DEPENDENCIES_COPY.errorFallback;
    }

    renderBodyAndFooter();
    announce(getAnnouncement());
  }

  function mount(container) {
    if (!rootEl) {
      rootEl = document.createElement('div');
      rootEl.className = 'deps-view';

      rootEl.appendChild(buildHeader());
      rootEl.appendChild(buildToolbar());

      bodySlotEl = document.createElement('div');
      bodySlotEl.className = 'deps-body-slot';
      rootEl.appendChild(bodySlotEl);

      footerSlotEl = document.createElement('div');
      footerSlotEl.className = 'deps-footer-slot';
      rootEl.appendChild(footerSlotEl);
    }

    container.appendChild(rootEl);

    if (!store.hasLoadedOnce) {
      fetchDependencies();
    } else {
      syncToolbarControls();
      renderBodyAndFooter();
      announce(getAnnouncement());
    }
  }

  return {
    mount,
    getAnnouncement,
  };
}
