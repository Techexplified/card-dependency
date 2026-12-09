import './styles/dependency-section.css';
import './styles/modal.css';
import {
  HEADER_CONFIG,
  MODAL_COMPACT_BREAKPOINT,
  OVERVIEW_COPY,
  SCOPE_OPTIONS,
  TRELLO_CONFIG,
} from './config/app.js';
import {
  NAV_ITEMS,
  STAT_TILES,
  THRESHOLDS,
} from './config/overview.js';
import { getNowMs, SNAPSHOT_CACHE_TTL_MS } from './config/trelloData.js';
import { init as initDataSource, invalidateCache, loadBoardDependencies, openCard } from './data/dataSource.js';
import { loadSettings } from './data/settingsStore.js';
import { selectOverviewMetrics } from './selectors/overview.js';
import {
  getAppState,
  openDependencyMap,
  setActiveView,
  subscribeAppStore,
} from './state/appStore.js';
import { getDataVersion } from './state/dataVersion.js';
import { openAddDependencyDialog } from './ui/addDependencyDialog.js';
import { createBlockedCardsView } from './ui/blockedCardsView.js';
import { buildStatePanel } from './ui/controls.js';
import { createDependenciesView } from './ui/dependenciesView.js';
import { createDependencyMapView } from './ui/dependencyMapView.js';
import { createIconSpan } from './ui/icons.js';
import { createSettingsView } from './ui/settingsView.js';
import { applyToneVars, buildStatTilesGrid } from './ui/statTiles.js';
import { formatDays, formatShortDate, pluralize } from './utils/formatters.js';

function initTrelloIframe() {
  if (typeof window === 'undefined' || !window.TrelloPowerUp?.iframe) {
    return null;
  }
  try {
    return window.TrelloPowerUp.iframe({
      appKey: TRELLO_CONFIG.appKey,
      appName: TRELLO_CONFIG.appName,
      appAuthor: TRELLO_CONFIG.appAuthor,
    });
  } catch {
    // Allow standalone local preview outside Trello iframe.
    return null;
  }
}

const trelloClient = initTrelloIframe();
initDataSource(trelloClient);

const state = {
  activeView: 'overview',
  status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
  scope: SCOPE_OPTIONS[0]?.id ?? 'this-board',
  metrics: null,
  loadedVersion: getDataVersion(),
  loadedAtMs: 0,
  errorMessage: '',
};

const appRoot = document.getElementById('app');
let liveRegionEl = null;

function announce(text) {
  if (liveRegionEl) {
    liveRegionEl.textContent = text;
  }
}

const dependenciesView = createDependenciesView({ announce });
const blockedCardsView = createBlockedCardsView({ announce });
const dependencyMapView = createDependencyMapView({ announce });
const settingsView = createSettingsView({ announce });

export { openDependencyMap };

function getAnnouncementText() {
  if (state.activeView === 'dependencies') {
    return dependenciesView.getAnnouncement();
  }
  if (state.activeView === 'blocked-cards') {
    return blockedCardsView.getAnnouncement();
  }
  if (state.activeView === 'dependency-map') {
    return dependencyMapView.getAnnouncement();
  }
  if (state.activeView === 'settings') {
    return settingsView.getAnnouncement();
  }
  if (state.activeView !== 'overview') {
    const activeNav = NAV_ITEMS.find((item) => item.id === state.activeView);
    return activeNav ? `${activeNav.label}: ${OVERVIEW_COPY.placeholderMessage}` : '';
  }
  if (state.status === 'loading') return OVERVIEW_COPY.loadingAnnouncement;
  if (state.status === 'empty') return OVERVIEW_COPY.emptyAnnouncement;
  if (state.status === 'error') return OVERVIEW_COPY.errorAnnouncement;
  return OVERVIEW_COPY.readyAnnouncement;
}

function buildHeader() {
  const header = document.createElement('header');
  header.className = 'app-header';

  const lockup = document.createElement('div');
  lockup.className = 'brand-lockup';
  lockup.appendChild(createIconSpan('brandLink', 'brand-logo'));

  const title = document.createElement('h1');
  title.className = 'brand-title';
  title.textContent = HEADER_CONFIG.title;

  lockup.appendChild(title);
  header.appendChild(lockup);
  return header;
}

function buildSidebar() {
  const nav = document.createElement('nav');
  nav.className = 'sidebar';
  nav.setAttribute('aria-label', 'Primary navigation');

  const list = document.createElement('ul');
  list.className = 'nav-list';

  for (const item of NAV_ITEMS) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-button';
    btn.setAttribute('aria-label', item.label);
    btn.setAttribute('title', item.label);
    if (state.activeView === item.id) {
      btn.setAttribute('aria-current', 'page');
    }

    btn.appendChild(createIconSpan(item.icon, 'nav-icon'));

    const label = document.createElement('span');
    label.className = 'nav-label';
    label.textContent = item.label;
    btn.appendChild(label);

    btn.addEventListener('click', () => {
      if (state.activeView === item.id) return;
      state.activeView = item.id;
      setActiveView(item.id);
      const cacheExpired =
        state.loadedAtMs > 0 && getNowMs() - state.loadedAtMs >= SNAPSHOT_CACHE_TTL_MS;
      const overviewNeedsLoad =
        state.loadedAtMs === 0 ||
        state.loadedVersion !== getDataVersion() ||
        cacheExpired;
      if (item.id === 'overview' && overviewNeedsLoad) {
        loadOverviewData();
        return;
      }
      render();
    });

    li.appendChild(btn);
    list.appendChild(li);
  }

  nav.appendChild(list);
  return nav;
}

function buildOverviewHeader() {
  const headerRow = document.createElement('div');
  headerRow.className = 'overview-header';

  const titleGroup = document.createElement('div');
  const h2 = document.createElement('h2');
  h2.className = 'page-title';
  h2.textContent = OVERVIEW_COPY.title;

  const subtitle = document.createElement('p');
  subtitle.className = 'page-subtitle';
  subtitle.textContent = OVERVIEW_COPY.subtitle;

  titleGroup.appendChild(h2);
  titleGroup.appendChild(subtitle);
  headerRow.appendChild(titleGroup);

  const scopeControl = document.createElement('div');
  scopeControl.className = 'scope-control';

  const select = document.createElement('select');
  select.className = 'scope-select';
  select.setAttribute('aria-label', OVERVIEW_COPY.scopeLabel);

  for (const option of SCOPE_OPTIONS) {
    const opt = document.createElement('option');
    opt.value = option.id;
    opt.textContent = option.label;
    opt.selected = option.id === state.scope;
    select.appendChild(opt);
  }

  select.addEventListener('change', (event) => {
    state.scope = event.target.value;
  });

  scopeControl.appendChild(select);
  scopeControl.appendChild(createIconSpan('chevronDown', 'scope-chevron'));
  headerRow.appendChild(scopeControl);

  return headerRow;
}

function buildLoadingOverview() {
  const fragment = document.createDocumentFragment();

  const statsGrid = document.createElement('div');
  statsGrid.className = 'stats-grid';
  for (let i = 0; i < STAT_TILES.length; i += 1) {
    const skel = document.createElement('div');
    skel.className = 'skeleton-tile';
    skel.setAttribute('aria-hidden', 'true');
    statsGrid.appendChild(skel);
  }
  fragment.appendChild(statsGrid);

  const list = document.createElement('div');
  list.className = 'attention-list';
  for (let i = 0; i < THRESHOLDS.maxNeedsAttention; i += 1) {
    const row = document.createElement('div');
    row.className = 'skeleton-row';
    row.setAttribute('aria-hidden', 'true');
    list.appendChild(row);
  }
  fragment.appendChild(list);

  return fragment;
}

function buildAttentionMeta(item) {
  const meta = document.createElement('div');
  meta.className = 'attention-meta';

  const blockingText = `${OVERVIEW_COPY.blockingPrefix} ${pluralize(item.blockingCount, 'card')}`;

  if (item.isOverdue) {
    const formattedDue = formatShortDate(item.due);
    meta.appendChild(
      document.createTextNode(
        `${blockingText}  •  ${OVERVIEW_COPY.dueDatePrefix} ${formattedDue} `
      )
    );
    const overdueSpan = document.createElement('span');
    overdueSpan.className = 'meta-overdue';
    overdueSpan.textContent = OVERVIEW_COPY.overdueBadge;
    meta.appendChild(overdueSpan);
  } else {
    const waitingText = `${OVERVIEW_COPY.waitingPrefix} ${formatDays(item.waitingDays)}`;
    meta.appendChild(document.createTextNode(`${blockingText}  •  ${waitingText}`));
  }

  return meta;
}

function buildReadyOverview() {
  const fragment = document.createDocumentFragment();
  const { counts, needsAttentionCount, needsAttentionItems } = state.metrics;

  fragment.appendChild(
    buildStatTilesGrid({
      tiles: STAT_TILES,
      counts,
      ariaLabel: 'Dependency metrics',
      columns: 2,
      useLabelTone: true,
    })
  );

  const attentionSection = document.createElement('section');
  attentionSection.setAttribute('aria-labelledby', 'needs-attention-heading');

  const sectionHeader = document.createElement('div');
  sectionHeader.className = 'section-header';

  const heading = document.createElement('h3');
  heading.id = 'needs-attention-heading';
  heading.className = 'section-title';
  heading.textContent = `${OVERVIEW_COPY.needsAttentionPrefix} (${needsAttentionCount})`;

  const viewAllBtn = document.createElement('button');
  viewAllBtn.type = 'button';
  viewAllBtn.className = 'view-all-btn';
  viewAllBtn.textContent = `${OVERVIEW_COPY.viewAllLabel} →`;
  viewAllBtn.addEventListener('click', () => {
    state.activeView = 'dependencies';
    setActiveView('dependencies');
    render();
  });

  sectionHeader.appendChild(heading);
  sectionHeader.appendChild(viewAllBtn);
  attentionSection.appendChild(sectionHeader);

  const list = document.createElement('div');
  list.className = 'attention-list';

  for (const item of needsAttentionItems) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'attention-row';
    applyToneVars(row, item.tone);

    row.appendChild(createIconSpan(item.icon, 'attention-icon-badge'));

    const body = document.createElement('div');
    body.className = 'attention-body';

    const title = document.createElement('div');
    title.className = 'attention-title';
    title.textContent = item.title;

    body.appendChild(title);
    body.appendChild(buildAttentionMeta(item));
    row.appendChild(body);
    row.appendChild(createIconSpan('chevronRight', 'attention-chevron'));

    row.addEventListener('click', () => {
      openCard(item.cardId);
    });

    list.appendChild(row);
  }

  attentionSection.appendChild(list);
  fragment.appendChild(attentionSection);

  return fragment;
}

function buildOverviewContent() {
  const container = document.createDocumentFragment();
  container.appendChild(buildOverviewHeader());

  if (state.status === 'loading') {
    container.appendChild(buildLoadingOverview());
    return container;
  }

  if (state.status === 'error') {
    container.appendChild(
      buildStatePanel({
        icon: 'alertTriangle',
        isError: true,
        title: OVERVIEW_COPY.errorTitle,
        description: state.errorMessage || OVERVIEW_COPY.errorFallback,
        actionLabel: OVERVIEW_COPY.retryLabel,
        onAction: () => {
          invalidateCache();
          loadOverviewData({ forceRefresh: true });
        },
      })
    );
    return container;
  }

  if (state.status === 'empty') {
    container.appendChild(
      buildStatePanel({
        icon: 'link',
        title: OVERVIEW_COPY.emptyTitle,
        description: OVERVIEW_COPY.emptyDescription,
      })
    );
    return container;
  }

  container.appendChild(buildReadyOverview());
  return container;
}

function buildPlaceholderView(navItem) {
  return buildStatePanel({
    icon: navItem.icon,
    title: navItem.label,
    description: OVERVIEW_COPY.placeholderMessage,
  });
}

function render() {
  if (!appRoot) return;
  appRoot.replaceChildren();

  appRoot.appendChild(buildHeader());

  const body = document.createElement('div');
  body.className = 'app-body';
  body.appendChild(buildSidebar());

  const main = document.createElement('main');
  const isFixedLayout =
    state.activeView === 'dependencies' ||
    state.activeView === 'blocked-cards' ||
    state.activeView === 'dependency-map' ||
    state.activeView === 'settings';
  main.className = isFixedLayout ? 'main-content main-content-fixed' : 'main-content';

  liveRegionEl = document.createElement('div');
  liveRegionEl.className = 'sr-only';
  liveRegionEl.setAttribute('aria-live', 'polite');
  liveRegionEl.textContent = getAnnouncementText();
  main.appendChild(liveRegionEl);

  if (state.activeView === 'overview') {
    main.appendChild(buildOverviewContent());
  } else if (state.activeView === 'dependencies') {
    dependenciesView.mount(main);
  } else if (state.activeView === 'blocked-cards') {
    blockedCardsView.mount(main);
  } else if (state.activeView === 'dependency-map') {
    dependencyMapView.mount(main);
  } else if (state.activeView === 'settings') {
    settingsView.mount(main);
  } else {
    const activeNav = NAV_ITEMS.find((item) => item.id === state.activeView) ?? NAV_ITEMS[0];
    main.appendChild(buildPlaceholderView(activeNav));
  }

  body.appendChild(main);
  appRoot.appendChild(body);
}

async function loadOverviewData({ forceRefresh = false } = {}) {
  state.status = 'loading';
  state.errorMessage = '';
  render();

  try {
    const rawData = await loadBoardDependencies({ forceRefresh });
    if (rawData?.error) {
      state.metrics = null;
      state.status = 'error';
      state.errorMessage = rawData.error;
    } else {
      const metrics = selectOverviewMetrics(rawData, THRESHOLDS);
      state.loadedVersion = getDataVersion();
      state.loadedAtMs = getNowMs();

      if (!metrics.hasDependencies) {
        state.metrics = metrics;
        state.status = 'empty';
      } else {
        state.metrics = metrics;
        state.status = 'ready';
      }
    }
  } catch (err) {
    state.metrics = null;
    state.status = 'error';
    state.errorMessage =
      err instanceof Error && err.message ? err.message : OVERVIEW_COPY.errorFallback;
  }

  render();
}

subscribeAppStore((nextAppState) => {
  if (nextAppState.activeView !== state.activeView) {
    state.activeView = nextAppState.activeView;
    render();
  }
});

// Ensure initial appStore mirrors state.activeView.
if (getAppState().activeView !== state.activeView) {
  setActiveView(state.activeView);
}

const MODAL_VIEW_ALLOWLIST = new Map([
  ['overview', 'overview'],
  ['dependencies', 'dependencies'],
  ['blocked', 'blocked-cards'],
  ['map', 'dependency-map'],
  ['settings', 'settings'],
]);

function parseInitialModalQuery() {
  if (typeof window === 'undefined') {
    return { view: null, card: null, add: false };
  }
  const params = new URLSearchParams(window.location.search);
  const rawView = params.get('view');
  const view = MODAL_VIEW_ALLOWLIST.get(rawView) ?? null;
  const rawCard = params.get('card');
  const card = rawCard && /^[0-9a-f]{24}$/.test(rawCard) ? rawCard : null;
  const add = params.get('add') === '1';
  return { view, card, add };
}

function syncAppSizeMode(width) {
  if (!appRoot) return;
  const measuredWidth =
    width || appRoot.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 0);
  if (!measuredWidth) return;
  const nextSize = measuredWidth < MODAL_COMPACT_BREAKPOINT ? 'compact' : 'regular';
  if (appRoot.getAttribute('data-size') !== nextSize) {
    appRoot.setAttribute('data-size', nextSize);
  }
}

if (appRoot) {
  syncAppSizeMode();
  if (typeof ResizeObserver !== 'undefined') {
    const rootObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width;
      syncAppSizeMode(width);
    });
    rootObserver.observe(appRoot);
  } else if (typeof window !== 'undefined') {
    window.addEventListener('resize', () => syncAppSizeMode());
  }
}

async function startModal() {
  const initialQuery = parseInitialModalQuery();
  if (initialQuery.view === 'dependency-map' && initialQuery.card) {
    state.activeView = 'dependency-map';
    openDependencyMap(initialQuery.card);
    render();
    return;
  }

  if (
    initialQuery.view === 'dependencies' &&
    initialQuery.add &&
    initialQuery.card
  ) {
    state.activeView = 'dependencies';
    setActiveView('dependencies');
    render();
    openAddDependencyDialog({ primaryCardId: initialQuery.card });
    return;
  }

  if (initialQuery.view) {
    if (initialQuery.view === 'overview') {
      loadOverviewData();
    } else {
      state.activeView = initialQuery.view;
      setActiveView(initialQuery.view);
      render();
    }
    return;
  }

  // No valid ?view= deep link: open user's configured defaultView (Overview on failure).
  let defaultTarget = 'overview';
  try {
    const userSettings = await loadSettings();
    defaultTarget =
      MODAL_VIEW_ALLOWLIST.get(userSettings?.defaultView) ?? 'overview';
  } catch {
    defaultTarget = 'overview';
  }

  if (defaultTarget === 'overview') {
    await loadOverviewData();
  } else {
    state.activeView = defaultTarget;
    setActiveView(defaultTarget);
    render();
  }
}

startModal().catch(() => {
  state.activeView = 'overview';
  state.status = 'error';
  state.errorMessage = OVERVIEW_COPY.errorFallback;
  render();
});
