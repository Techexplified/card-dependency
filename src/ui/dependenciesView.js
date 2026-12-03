import {
  DEPENDENCIES_COPY,
  DEPENDENCY_COLUMNS,
  DEPENDENCY_FILTERS,
  DEPENDENCY_PAGE_SIZE,
  DEPENDENCY_STATUS_MAP,
  DEPENDENCY_TYPE_LABELS,
  SEARCH_DEBOUNCE_MS,
} from '../config/dependencies.js';
import {
  formatStorageWarning,
  getNowMs,
  SNAPSHOT_CACHE_TTL_MS,
  TRELLO_DATA_COPY,
  WARN_RATIO,
} from '../config/trelloData.js';
import {
  getDependencyFilterOptions,
  getUsage,
  invalidateCache,
  openCard,
  queryDependencies,
} from '../data/dataSource.js';
import { formatDays } from '../utils/formatters.js';
import { getDataVersion, subscribeDataVersion } from '../state/dataVersion.js';
import { openAddDependencyDialog } from './addDependencyDialog.js';
import {
  buildFilterSelect,
  buildSearchInput,
  buildStatePanel,
  syncFilterSelectOptions,
} from './controls.js';
import { createIconSpan } from './icons.js';
import { buildTableShell, buildTableSkeleton } from './tableShell.js';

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
      lists: [],
    },
    selectedIds: new Set(),
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'filteredEmpty' | 'error'
    isUpdating: false,
    hasLoadedOnce: false,
    loadedVersion: getDataVersion(),
    loadedAtMs: 0,
    truncated: false,
    usage: null,
    optionsLoaded: false,
    errorMessage: '',
    requestId: 0,
  };

  let rootEl = null;
  let searchInputEl = null;
  let filterSelectEls = new Map();
  let bodySlotEl = null;
  let footerSlotEl = null;

  function hasActiveFilters() {
    return (
      store.search.trim() !== '' ||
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
      const selectEl = filterSelectEls.get(filterDef.id);
      if (!selectEl) continue;

      const dynamicOptions =
        filterDef.source === 'lists'
          ? store.filterOptions.lists
          : filterDef.options ?? [];

      syncFilterSelectOptions(selectEl, {
        label: filterDef.label,
        allLabel: DEPENDENCIES_COPY.allOptionLabel,
        options: dynamicOptions,
        currentValue: store.filters[filterDef.id],
      });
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
      openAddDependencyDialog();
    });

    header.appendChild(addBtn);
    return header;
  }

  function buildToolbar() {
    const toolbar = document.createElement('div');
    toolbar.className = 'deps-toolbar';

    const searchControl = buildSearchInput({
      value: store.search,
      placeholder: DEPENDENCIES_COPY.searchPlaceholder,
      ariaLabel: DEPENDENCIES_COPY.searchAriaLabel,
      debounceMs: SEARCH_DEBOUNCE_MS,
      onSearch: (nextValue) => {
        store.search = nextValue;
        store.page = 1;
        fetchDependencies();
      },
    });
    searchInputEl = searchControl.inputEl;
    toolbar.appendChild(searchControl.element);

    const filtersGroup = document.createElement('div');
    filtersGroup.className = 'deps-filters';
    filterSelectEls = new Map();

    for (const filterDef of DEPENDENCY_FILTERS) {
      const { element, selectEl } = buildFilterSelect({
        label: filterDef.label,
        onChange: (value) => {
          store.filters[filterDef.id] = value;
          store.page = 1;
          fetchDependencies();
        },
      });
      filterSelectEls.set(filterDef.id, selectEl);
      filtersGroup.appendChild(element);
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

  function renderDependencyCell(td, col, row) {
    if (col.kind === 'card') {
      const cardCell = document.createElement('div');
      cardCell.className = 'card-cell';
      cardCell.appendChild(createIconSpan('card', 'card-cell-icon'));

      const cardText = document.createElement('div');
      cardText.className = 'card-cell-text';

      const cardTitle = document.createElement('div');
      cardTitle.className = 'card-cell-title';
      cardTitle.textContent = row.card.title;
      cardTitle.setAttribute('title', row.card.title);

      const cardMeta = document.createElement('div');
      cardMeta.className = 'card-cell-meta';
      cardMeta.textContent = row.card.listName;
      if (row.card.listName) {
        cardMeta.setAttribute('title', row.card.listName);
      }

      cardText.appendChild(cardTitle);
      cardText.appendChild(cardMeta);
      cardCell.appendChild(cardText);
      td.appendChild(cardCell);
      return;
    }

    if (col.kind === 'type') {
      const typeMeta = DEPENDENCY_TYPE_LABELS[row.type] ?? {
        label: row.type,
        tone: 'purple',
      };
      const typePill = document.createElement('span');
      typePill.className = `type-pill type-pill-${typeMeta.tone}`;
      typePill.textContent = typeMeta.label;
      td.appendChild(typePill);
      return;
    }

    if (col.kind === 'arrow') {
      const arrowGlyph = document.createElement('span');
      arrowGlyph.className = 'arrow-glyph';
      arrowGlyph.setAttribute('aria-hidden', 'true');
      arrowGlyph.textContent = '→';
      td.appendChild(arrowGlyph);
      return;
    }

    if (col.kind === 'related') {
      const relatedTitle = document.createElement('div');
      relatedTitle.className = 'related-card-title';
      relatedTitle.textContent = row.related.title;
      relatedTitle.setAttribute('title', row.related.title);
      td.appendChild(relatedTitle);
      return;
    }

    if (col.kind === 'status') {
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
      td.appendChild(statusPill);
      return;
    }

    if (col.kind === 'waitingFor') {
      const waitingSpan = document.createElement('span');
      waitingSpan.className =
        row.waitingDays == null ? 'waiting-text waiting-muted' : 'waiting-text';
      waitingSpan.textContent =
        row.waitingDays == null
          ? '–'
          : formatDays(row.waitingDays, { capitalize: true });
      td.appendChild(waitingSpan);
      return;
    }

    if (col.kind === 'action') {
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
      td.appendChild(openBtn);
    }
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

  function appendFooterAndNotice() {
    footerSlotEl.appendChild(buildFooter());
    if (store.truncated) {
      const notice = document.createElement('p');
      notice.className = 'truncation-notice';
      notice.textContent = TRELLO_DATA_COPY.truncationNotice;
      footerSlotEl.appendChild(notice);
    }
    if (store.usage && !store.usage.error && store.usage.ratio >= WARN_RATIO) {
      const warning = document.createElement('p');
      warning.className = 'storage-warning-notice';
      warning.setAttribute('role', 'status');
      warning.textContent = formatStorageWarning(store.usage.count, store.usage.capacity);
      footerSlotEl.appendChild(warning);
    }
  }

  function renderBodyAndFooter() {
    if (!bodySlotEl || !footerSlotEl) return;

    bodySlotEl.replaceChildren();
    footerSlotEl.replaceChildren();

    if (store.status === 'loading') {
      bodySlotEl.appendChild(buildTableSkeleton(store.pageSize));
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
            invalidateCache();
            store.hasLoadedOnce = false;
            store.optionsLoaded = false;
            fetchDependencies({ forceRefresh: true });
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
          actionLabel: DEPENDENCIES_COPY.addButtonLabel,
          actionVariant: 'primary',
          onAction: () => openAddDependencyDialog(),
        })
      );
      appendFooterAndNotice();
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
      appendFooterAndNotice();
      return;
    }

    // TODO: Add bulk actions bar here when bulk operations (e.g. remove/resolve) are implemented.
    bodySlotEl.appendChild(
      buildTableShell({
        columns: DEPENDENCY_COLUMNS,
        rows: store.items,
        sort: store.sort,
        selectedIds: store.selectedIds,
        selectAllLabel: DEPENDENCIES_COPY.selectAllLabel,
        getRowId: (row) => row.id,
        getRowSelectLabel: (row) =>
          `${DEPENDENCIES_COPY.selectRowPrefix} ${row.card.title}`,
        onSort: cycleSort,
        renderCell: renderDependencyCell,
        isUpdating: store.isUpdating,
      })
    );
    appendFooterAndNotice();
  }

  async function fetchDependencies({ forceRefresh = false } = {}) {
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
        : getDependencyFilterOptions({ forceRefresh });

      const queryPromise = queryDependencies({
        search: store.search,
        listId: store.filters.listId,
        type: store.filters.type,
        status: store.filters.status,
        sortKey: store.sort.key,
        sortDir: store.sort.dir,
        page: store.page,
        pageSize: store.pageSize,
        forceRefresh,
      });

      const [optionsResult, queryResult, usageResult] = await Promise.all([
        optionsPromise,
        queryPromise,
        getUsage().catch(() => null),
      ]);

      if (reqId !== store.requestId) {
        return;
      }

      store.usage = usageResult && !usageResult.error ? usageResult : null;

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
      store.truncated = Boolean(queryResult.truncated);
      store.hasLoadedOnce = true;
      store.loadedVersion = getDataVersion();
      store.loadedAtMs = getNowMs();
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

    const cacheExpired =
      store.loadedAtMs > 0 && getNowMs() - store.loadedAtMs >= SNAPSHOT_CACHE_TTL_MS;
    if (!store.hasLoadedOnce || store.loadedVersion !== getDataVersion() || cacheExpired) {
      fetchDependencies();
    } else {
      syncToolbarControls();
      renderBodyAndFooter();
      announce(getAnnouncement());
    }
  }

  subscribeDataVersion(() => {
    if (store.hasLoadedOnce && rootEl?.isConnected) {
      fetchDependencies();
    }
  });

  return {
    mount,
    getAnnouncement,
  };
}
