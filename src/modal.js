import './styles/modal.css';
import {
  HEADER_CONFIG,
  OVERVIEW_COPY,
  SCOPE_OPTIONS,
  TRELLO_CONFIG,
} from './config/app.js';
import {
  NAV_ITEMS,
  STAT_TILES,
  THRESHOLDS,
  TONE_COLORS,
} from './config/overview.js';
import { loadBoardDependencies, openCard } from './data/dataSource.js';
import { selectOverviewMetrics } from './selectors/overview.js';
import { createDependenciesView } from './ui/dependenciesView.js';
import { createIconSpan } from './ui/icons.js';
import { formatShortDate, pluralize } from './utils/formatters.js';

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

initTrelloIframe();

const state = {
  activeView: 'overview',
  status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
  scope: SCOPE_OPTIONS[0]?.id ?? 'this-board',
  metrics: null,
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

function applyToneVars(element, toneKey, labelToneKey) {
  const tone = TONE_COLORS[toneKey];
  if (tone) {
    element.style.setProperty('--tone-color', tone.color);
    element.style.setProperty('--tone-surface', tone.surface);
    element.style.setProperty('--tone-border', tone.border);
    element.style.setProperty('--tone-glow', tone.glow);
  }
  if (labelToneKey && TONE_COLORS[labelToneKey]) {
    element.style.setProperty('--label-tone-color', TONE_COLORS[labelToneKey].color);
  }
}

function getAnnouncementText() {
  if (state.activeView === 'dependencies') {
    return dependenciesView.getAnnouncement();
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
    if (state.activeView === item.id) {
      btn.setAttribute('aria-current', 'page');
    }

    btn.appendChild(createIconSpan(item.icon, 'nav-icon'));

    const label = document.createElement('span');
    label.textContent = item.label;
    btn.appendChild(label);

    btn.addEventListener('click', () => {
      if (state.activeView === item.id) return;
      state.activeView = item.id;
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
    const waitingText = `${OVERVIEW_COPY.waitingPrefix} ${pluralize(item.waitingDays, 'day')}`;
    meta.appendChild(document.createTextNode(`${blockingText}  •  ${waitingText}`));
  }

  return meta;
}

function buildReadyOverview() {
  const fragment = document.createDocumentFragment();
  const { counts, needsAttentionCount, needsAttentionItems } = state.metrics;

  const statsGrid = document.createElement('section');
  statsGrid.className = 'stats-grid';
  statsGrid.setAttribute('aria-label', 'Dependency metrics');

  for (const tileDef of STAT_TILES) {
    const tile = document.createElement('article');
    tile.className = 'stat-tile';
    applyToneVars(tile, tileDef.tone, tileDef.labelTone);

    tile.appendChild(createIconSpan(tileDef.icon, 'stat-icon-tile'));

    const content = document.createElement('div');
    content.className = 'stat-content';

    const valueEl = document.createElement('div');
    valueEl.className = 'stat-value';
    valueEl.textContent = String(counts[tileDef.id] ?? 0);

    const labelEl = document.createElement('div');
    labelEl.className =
      tileDef.labelTone === 'danger' ? 'stat-label stat-label-danger' : 'stat-label';
    labelEl.textContent = tileDef.label;

    content.appendChild(valueEl);
    content.appendChild(labelEl);
    tile.appendChild(content);
    statsGrid.appendChild(tile);
  }

  fragment.appendChild(statsGrid);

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
        onAction: loadOverviewData,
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
  main.className =
    state.activeView === 'dependencies' ? 'main-content main-content-fixed' : 'main-content';

  liveRegionEl = document.createElement('div');
  liveRegionEl.className = 'sr-only';
  liveRegionEl.setAttribute('aria-live', 'polite');
  liveRegionEl.textContent = getAnnouncementText();
  main.appendChild(liveRegionEl);

  if (state.activeView === 'overview') {
    main.appendChild(buildOverviewContent());
  } else if (state.activeView === 'dependencies') {
    dependenciesView.mount(main);
  } else {
    const activeNav = NAV_ITEMS.find((item) => item.id === state.activeView) ?? NAV_ITEMS[0];
    main.appendChild(buildPlaceholderView(activeNav));
  }

  body.appendChild(main);
  appRoot.appendChild(body);
}

async function loadOverviewData() {
  state.status = 'loading';
  state.errorMessage = '';
  render();

  try {
    const rawData = await loadBoardDependencies();
    if (rawData?.error) {
      state.metrics = null;
      state.status = 'error';
      state.errorMessage = rawData.error;
    } else {
      const metrics = selectOverviewMetrics(rawData, THRESHOLDS);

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

loadOverviewData();
