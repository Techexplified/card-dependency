import {
  BLOCKED_COLUMNS,
  BLOCKED_COPY,
  BLOCKED_FILTERS,
  BLOCKED_SEARCH_DEBOUNCE_MS,
  BLOCKED_TILE_IDS,
  BLOCKED_WAITING_THRESHOLDS,
  BLOCKED_WAITING_TONES,
} from '../config/blocked.js';
import { STAT_TILES } from '../config/overview.js';
import {
  getNowMs,
  SNAPSHOT_CACHE_TTL_MS,
  TRELLO_DATA_COPY,
} from '../config/trelloData.js';
import {
  getBlockedFilterOptions,
  invalidateCache,
  openCard,
  queryBlockedCards,
} from '../data/dataSource.js';
import {
  getBlockedWaitingTone,
  isCardOverdue,
} from '../selectors/blocked.js';
import { getDataVersion } from '../state/dataVersion.js';
import { formatDays, formatShortDate, pluralize } from '../utils/formatters.js';
import {
  buildFilterSelect,
  buildSearchInput,
  buildStatePanel,
  syncFilterSelectOptions,
} from './controls.js';
import { createIconSpan } from './icons.js';
import { buildStatTilesGrid } from './statTiles.js';
import { buildTableShell, buildTableSkeleton } from './tableShell.js';

const BLOCKED_TILES = BLOCKED_TILE_IDS.map((id) =>
  STAT_TILES.find((tile) => tile.id === id)
).filter(Boolean);

export function createBlockedCardsView({ announce }) {
  const store = {
    search: '',
    filters: {
      waitingMin: 'all',
      listId: 'all',
      assigneeId: 'all',
    },
    sort: {
      key: null,
      dir: 'none', // 'none' | 'asc' | 'desc'
    },
    rows: [],
    summary: {
      blocked: 0,
      overdueBlockers: 0,
      waiting7: 0,
    },
    now: null,
    filterOptions: {
      lists: [],
      members: [],
    },
    selectedIds: new Set(),
    status: 'loading', // 'loading' | 'ready' | 'empty' | 'filteredEmpty' | 'error'
    isUpdating: false,
    hasLoadedOnce: false,
    loadedVersion: getDataVersion(),
    loadedAtMs: 0,
    truncated: false,
    optionsLoaded: false,
    errorMessage: '',
    requestId: 0,
    menuOpen: false,
  };

  let rootEl = null;
  let tilesSlotEl = null;
  let searchInputEl = null;
  let filterSelectEls = new Map();
  let bodySlotEl = null;
  let footerSlotEl = null;
  let menuCleanup = null;

  function hasActiveFilters() {
    return (
      store.search.trim() !== '' ||
      store.filters.waitingMin !== 'all' ||
      store.filters.listId !== 'all' ||
      store.filters.assigneeId !== 'all'
    );
  }

  function closeMenu({ restoreFocus = false, triggerBtn = null } = {}) {
    if (menuCleanup) {
      menuCleanup();
      menuCleanup = null;
    }
    store.menuOpen = false;
    if (restoreFocus && triggerBtn && document.contains(triggerBtn)) {
      triggerBtn.focus();
    }
  }

  function getAnnouncement() {
    if (store.status === 'loading') return BLOCKED_COPY.loadingAnnouncement;
    if (store.status === 'error') return BLOCKED_COPY.errorAnnouncement;
    if (store.status === 'empty') return BLOCKED_COPY.emptyAnnouncement;
    if (store.status === 'filteredEmpty') return BLOCKED_COPY.filteredEmptyAnnouncement;
    return `${pluralize(store.rows.length, 'blocked card')} shown. ${store.selectedIds.size} ${BLOCKED_COPY.selectedSuffix}.`;
  }

  function syncToolbarControls() {
    if (searchInputEl && searchInputEl.value !== store.search) {
      searchInputEl.value = store.search;
    }

    for (const filterDef of BLOCKED_FILTERS) {
      const selectEl = filterSelectEls.get(filterDef.id);
      if (!selectEl) continue;

      const dynamicOptions =
        filterDef.source === 'lists'
          ? store.filterOptions.lists
          : filterDef.source === 'members'
            ? store.filterOptions.members
            : filterDef.options ?? [];

      syncFilterSelectOptions(selectEl, {
        label: filterDef.label,
        allLabel: BLOCKED_COPY.allOptionLabel,
        options: dynamicOptions,
        currentValue: store.filters[filterDef.id],
      });
    }
  }

  function buildHeader() {
    const header = document.createElement('div');
    header.className = 'blocked-header';

    const h2 = document.createElement('h2');
    h2.className = 'page-title';
    h2.textContent = BLOCKED_COPY.title;

    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle';
    subtitle.textContent = BLOCKED_COPY.subtitle;

    header.appendChild(h2);
    header.appendChild(subtitle);
    return header;
  }

  function buildToolbar() {
    const toolbar = document.createElement('div');
    toolbar.className = 'deps-toolbar';

    const searchControl = buildSearchInput({
      value: store.search,
      placeholder: BLOCKED_COPY.searchPlaceholder,
      ariaLabel: BLOCKED_COPY.searchAriaLabel,
      debounceMs: BLOCKED_SEARCH_DEBOUNCE_MS,
      onSearch: (nextValue) => {
        store.search = nextValue;
        fetchBlockedCards();
      },
    });
    searchInputEl = searchControl.inputEl;
    toolbar.appendChild(searchControl.element);

    const filtersGroup = document.createElement('div');
    filtersGroup.className = 'deps-filters';
    filterSelectEls = new Map();

    for (const filterDef of BLOCKED_FILTERS) {
      const { element, selectEl } = buildFilterSelect({
        label: filterDef.label,
        onChange: (value) => {
          store.filters[filterDef.id] = value;
          fetchBlockedCards();
        },
      });
      filterSelectEls.set(filterDef.id, selectEl);
      filtersGroup.appendChild(element);
    }

    toolbar.appendChild(filtersGroup);
    syncToolbarControls();
    return toolbar;
  }

  function renderTiles() {
    if (!tilesSlotEl) return;
    tilesSlotEl.replaceChildren();

    if (store.status === 'loading' && !store.hasLoadedOnce) {
      const skeletonGrid = document.createElement('div');
      skeletonGrid.className = 'stats-grid stats-grid-3';
      for (let i = 0; i < BLOCKED_TILES.length; i += 1) {
        const skel = document.createElement('div');
        skel.className = 'skeleton-tile skeleton-tile-compact';
        skel.setAttribute('aria-hidden', 'true');
        skeletonGrid.appendChild(skel);
      }
      tilesSlotEl.appendChild(skeletonGrid);
      return;
    }

    const tileCounts = {
      blocked: store.summary.blocked,
      overdue: store.summary.overdueBlockers,
      waiting: store.summary.waiting7,
    };

    tilesSlotEl.appendChild(
      buildStatTilesGrid({
        tiles: BLOCKED_TILES,
        counts: tileCounts,
        ariaLabel: BLOCKED_COPY.metricsAriaLabel,
        columns: 3,
        useLabelTone: false,
      })
    );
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
    fetchBlockedCards();
  }

  function renderBlockedCell(td, col, row) {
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

    if (col.kind === 'blockedBy') {
      // TODO: popover listing the blocker cards.
      const count = row.blockedBy?.length ?? 0;
      const pill = document.createElement('span');
      pill.className = 'type-pill type-pill-purple';
      pill.textContent = pluralize(count, 'card');
      td.appendChild(pill);
      return;
    }

    if (col.kind === 'waitingFor') {
      if (row.waitingDays == null) {
        const dash = document.createElement('span');
        dash.className = 'waiting-text waiting-muted';
        dash.textContent = '–';
        td.appendChild(dash);
        return;
      }

      const tone = getBlockedWaitingTone(row.waitingDays, BLOCKED_WAITING_THRESHOLDS);
      const toneClass = BLOCKED_WAITING_TONES[tone] ?? BLOCKED_WAITING_TONES.neutral;
      const chip = document.createElement('span');
      chip.className = `waiting-chip ${toneClass}`;
      chip.textContent = formatDays(row.waitingDays, { capitalize: true });
      td.appendChild(chip);
      return;
    }

    if (col.kind === 'due') {
      if (!row.card.due) {
        const dash = document.createElement('span');
        dash.className = 'waiting-text waiting-muted';
        dash.textContent = '–';
        td.appendChild(dash);
        return;
      }

      const dueWrap = document.createElement('div');
      dueWrap.className = 'due-cell';

      const dateSpan = document.createElement('span');
      dateSpan.className = 'due-date-text';
      dateSpan.textContent = formatShortDate(row.card.due);
      dueWrap.appendChild(dateSpan);

      if (isCardOverdue(row.card, store.now)) {
        const overdueChip = document.createElement('span');
        overdueChip.className = 'overdue-chip';
        overdueChip.textContent = BLOCKED_COPY.overdueChipLabel;
        dueWrap.appendChild(overdueChip);
      }

      td.appendChild(dueWrap);
      return;
    }

    if (col.kind === 'action') {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'row-open-btn';
      openBtn.setAttribute(
        'aria-label',
        `${BLOCKED_COPY.openCardPrefix} ${row.card.title}`
      );
      openBtn.appendChild(createIconSpan('chevronRight', 'row-open-icon'));
      openBtn.addEventListener('click', () => {
        openCard(row.card.id);
      });
      td.appendChild(openBtn);
    }
  }

  function renderFooter() {
    if (!footerSlotEl) return;
    closeMenu();
    footerSlotEl.replaceChildren();

    const bar = document.createElement('div');
    bar.className = 'blocked-bottom-bar';

    const selectedCount = store.selectedIds.size;
    const countText = document.createElement('span');
    countText.className = 'selected-count-text';
    countText.textContent = `${selectedCount} ${BLOCKED_COPY.selectedSuffix}`;
    bar.appendChild(countText);

    // TODO: bulk actions are undefined, define with the backend.
    const menuWrap = document.createElement('div');
    menuWrap.className = 'bulk-action-wrap';

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'bulk-action-btn';
    const isDisabled = selectedCount === 0 || store.status !== 'ready';
    actionBtn.disabled = isDisabled;
    actionBtn.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
    actionBtn.setAttribute('aria-haspopup', 'menu');
    actionBtn.setAttribute('aria-expanded', 'false');

    const btnLabel = document.createElement('span');
    btnLabel.textContent = BLOCKED_COPY.changeDependencyLabel;
    actionBtn.appendChild(btnLabel);
    actionBtn.appendChild(createIconSpan('chevronDown', 'bulk-action-chevron'));

    actionBtn.addEventListener('click', () => {
      if (actionBtn.disabled) return;
      if (store.menuOpen) {
        closeMenu({ restoreFocus: true, triggerBtn: actionBtn });
        return;
      }

      const menu = document.createElement('div');
      menu.className = 'bulk-action-menu';
      menu.setAttribute('role', 'menu');
      menu.setAttribute('aria-label', BLOCKED_COPY.changeDependencyLabel);

      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = 'bulk-menu-item';
      itemBtn.setAttribute('role', 'menuitem');
      itemBtn.setAttribute('aria-disabled', 'true');
      itemBtn.textContent = BLOCKED_COPY.menuComingSoonLabel;
      itemBtn.addEventListener('click', (event) => {
        event.preventDefault();
      });

      menu.appendChild(itemBtn);
      menuWrap.appendChild(menu);
      store.menuOpen = true;
      actionBtn.setAttribute('aria-expanded', 'true');
      itemBtn.focus();

      function onDocKeyDown(event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          closeMenu({ restoreFocus: true, triggerBtn: actionBtn });
        }
      }

      function onDocMouseDown(event) {
        if (!menuWrap.contains(event.target)) {
          closeMenu();
        }
      }

      document.addEventListener('keydown', onDocKeyDown, true);
      document.addEventListener('mousedown', onDocMouseDown, true);

      menuCleanup = () => {
        document.removeEventListener('keydown', onDocKeyDown, true);
        document.removeEventListener('mousedown', onDocMouseDown, true);
        menu.remove();
        actionBtn.setAttribute('aria-expanded', 'false');
      };
    });

    menuWrap.appendChild(actionBtn);
    bar.appendChild(menuWrap);
    footerSlotEl.appendChild(bar);

    if (store.truncated) {
      const notice = document.createElement('p');
      notice.className = 'truncation-notice';
      notice.textContent = TRELLO_DATA_COPY.truncationNotice;
      footerSlotEl.appendChild(notice);
    }
  }

  function renderBodyAndFooter() {
    if (!bodySlotEl || !footerSlotEl) return;

    renderTiles();
    bodySlotEl.replaceChildren();

    if (store.status === 'loading') {
      bodySlotEl.appendChild(buildTableSkeleton(4));
      renderFooter();
      return;
    }

    if (store.status === 'error') {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'alertTriangle',
          isError: true,
          title: BLOCKED_COPY.errorTitle,
          description: store.errorMessage || BLOCKED_COPY.errorFallback,
          actionLabel: BLOCKED_COPY.retryLabel,
          onAction: () => {
            invalidateCache();
            store.hasLoadedOnce = false;
            store.optionsLoaded = false;
            fetchBlockedCards({ forceRefresh: true });
          },
        })
      );
      renderFooter();
      return;
    }

    if (store.status === 'empty') {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'blocked',
          title: BLOCKED_COPY.emptyTitle,
          description: BLOCKED_COPY.emptyDescription,
        })
      );
      renderFooter();
      return;
    }

    if (store.status === 'filteredEmpty') {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'search',
          title: BLOCKED_COPY.filteredEmptyTitle,
          description: BLOCKED_COPY.filteredEmptyDescription,
          actionLabel: BLOCKED_COPY.clearFiltersLabel,
          onAction: () => {
            store.search = '';
            store.filters = {
              waitingMin: 'all',
              listId: 'all',
              assigneeId: 'all',
            };
            syncToolbarControls();
            fetchBlockedCards();
          },
        })
      );
      renderFooter();
      return;
    }

    bodySlotEl.appendChild(
      buildTableShell({
        columns: BLOCKED_COLUMNS,
        rows: store.rows,
        sort: store.sort,
        selectedIds: store.selectedIds,
        selectAllLabel: BLOCKED_COPY.selectAllLabel,
        getRowId: (row) => row.card.id,
        getRowSelectLabel: (row) =>
          `${BLOCKED_COPY.selectRowPrefix} ${row.card.title}`,
        onSort: cycleSort,
        onSelectionChange: () => {
          renderFooter();
          announce(getAnnouncement());
        },
        renderCell: renderBlockedCell,
        isUpdating: store.isUpdating,
        tableClassName: 'deps-table blocked-table',
      })
    );
    renderFooter();
  }

  async function fetchBlockedCards({ forceRefresh = false } = {}) {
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
        : getBlockedFilterOptions({ forceRefresh });

      const queryPromise = queryBlockedCards({
        search: store.search,
        waitingMin: store.filters.waitingMin,
        listId: store.filters.listId,
        assigneeId: store.filters.assigneeId,
        sortKey: store.sort.key,
        sortDir: store.sort.dir,
        forceRefresh,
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
          lists: optionsResult.lists ?? [],
          members: optionsResult.members ?? [],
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

      store.rows = queryResult.items ?? [];
      store.summary = queryResult.summary ?? {
        blocked: 0,
        overdueBlockers: 0,
        waiting7: 0,
      };
      store.now = queryResult.now ?? null;
      store.truncated = Boolean(queryResult.truncated);
      store.hasLoadedOnce = true;
      store.loadedVersion = getDataVersion();
      store.loadedAtMs = getNowMs();
      store.isUpdating = false;

      if (store.summary.blocked === 0) {
        store.selectedIds.clear();
        store.status = 'empty';
      } else {
        // When unfiltered, drop any selected IDs that disappeared on refresh while keeping
        // selections made prior to narrowing via filters/search.
        if (!hasActiveFilters()) {
          const validIds = new Set(store.rows.map((row) => row.card.id));
          for (const id of store.selectedIds) {
            if (!validIds.has(id)) {
              store.selectedIds.delete(id);
            }
          }
        }
        store.status = store.rows.length === 0 ? 'filteredEmpty' : 'ready';
      }
    } catch (err) {
      if (reqId !== store.requestId) {
        return;
      }
      store.isUpdating = false;
      store.status = 'error';
      store.errorMessage =
        err instanceof Error && err.message ? err.message : BLOCKED_COPY.errorFallback;
    }

    renderBodyAndFooter();
    announce(getAnnouncement());
  }

  function mount(container) {
    if (!rootEl) {
      rootEl = document.createElement('div');
      rootEl.className = 'deps-view';

      rootEl.appendChild(buildHeader());

      tilesSlotEl = document.createElement('div');
      tilesSlotEl.className = 'blocked-tiles-slot';
      rootEl.appendChild(tilesSlotEl);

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
      fetchBlockedCards();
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
