import './styles/card-section.css';
import {
  BOARD_BUTTON_CONFIG,
  MODAL_FULLSCREEN,
  TRELLO_CONFIG,
} from './config/app.js';
import {
  CARD_SECTION_COPY,
  CARD_SECTION_LIMITS,
  CARD_SECTION_STATUS_MAP,
} from './config/cardSection.js';
import {
  getCardNeighborhood,
  init as initDataSource,
  invalidateCache,
  openCard,
} from './data/dataSource.js';
import { createIconSpan } from './ui/icons.js';
import { formatDays, pluralize } from './utils/formatters.js';

const STATUS_RANK = {
  overdue: 0,
  waiting: 1,
  resolved: 2,
};

function isStubPreviewMode() {
  if (import.meta.env.VITE_ENABLE_STUBS !== 'true') return false;
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('source') === 'stub' && Boolean(params.get('card'));
}

function getQueryParam(name) {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get(name);
}

function normalizeTheme(rawTheme) {
  return rawTheme === 'light' ? 'light' : 'dark';
}

/**
 * Sorts blockers or dependents:
 * overdue first, then waiting by days descending, then resolved, then title alphabetically.
 */
function sortItems(items) {
  return [...(items ?? [])].sort((a, b) => {
    const rankDiff = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
    if (rankDiff !== 0) return rankDiff;
    if (a.status === 'waiting' && b.status === 'waiting') {
      const daysDiff = (b.waitingDays ?? 0) - (a.waitingDays ?? 0);
      if (daysDiff !== 0) return daysDiff;
    }
    return String(a.card?.title ?? '').localeCompare(
      String(b.card?.title ?? ''),
      undefined,
      { sensitivity: 'base' }
    );
  });
}

const rootEl = document.getElementById('root');
const isStubMode = isStubPreviewMode();

const store = {
  cardId: null,
  status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
  isUpdating: false,
  hasLoadedOnce: false,
  neighborhood: null,
  infoOpen: false,
  dependentsOpen: false,
  expandedBlockers: false,
  expandedDependents: false,
  errorMessage: '',
  requestId: 0,
};

let trelloClient = null;
let liveRegionEl = null;
let reloadTimer = null;
let resizeTimer = null;

function revealBody() {
  if (typeof document !== 'undefined' && document.body) {
    document.body.classList.add('is-theme-ready');
  }
}

function applyTheme(rawTheme) {
  const theme = normalizeTheme(rawTheme);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    const metaEl = document.querySelector('meta[name="color-scheme"]');
    if (metaEl) {
      metaEl.setAttribute('content', theme);
    }
  }
  if (rootEl) {
    rootEl.setAttribute('data-theme', theme);
  }
  revealBody();
}

function syncThemeFromContext() {
  if (isStubMode) {
    applyTheme(getQueryParam('theme') || 'dark');
    return;
  }
  try {
    const ctx = trelloClient?.getContext?.();
    applyTheme(ctx?.theme || ctx?.initialTheme);
  } catch {
    applyTheme('dark');
  }
}

function announce(text) {
  if (liveRegionEl) {
    liveRegionEl.textContent = text;
  }
}

function getAnnouncementText() {
  if (store.status === 'loading' && !store.hasLoadedOnce) {
    return CARD_SECTION_COPY.loadingAnnouncement;
  }
  if (store.status === 'error') {
    return CARD_SECTION_COPY.errorAnnouncement;
  }
  if (store.status === 'empty') {
    return CARD_SECTION_COPY.emptyAnnouncement;
  }
  if (store.neighborhood) {
    const blockerText = pluralize(store.neighborhood.blockers.length, 'blocker');
    const dependentText = pluralize(
      store.neighborhood.dependents.length,
      'dependent'
    );
    return `Dependencies loaded: ${blockerText}, ${dependentText}.`;
  }
  return '';
}

function performSizeTo() {
  if (!trelloClient || typeof trelloClient.sizeTo !== 'function' || !rootEl) {
    return;
  }
  try {
    const res = trelloClient.sizeTo('#root');
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Silent UI-safe no-op if Trello sizeTo fails.
  }
}

function scheduleSizeTo() {
  if (!trelloClient || typeof trelloClient.sizeTo !== 'function') {
    return;
  }
  if (resizeTimer) {
    clearTimeout(resizeTimer);
  }
  resizeTimer = setTimeout(() => {
    resizeTimer = null;
    performSizeTo();
  }, CARD_SECTION_LIMITS.resizeDebounceMs);
}

function openAddModalForCard() {
  if (!trelloClient || typeof trelloClient.modal !== 'function' || !store.cardId) {
    return;
  }
  try {
    const res = trelloClient.modal({
      url: `${BOARD_BUTTON_CONFIG.modalUrl}?view=dependencies&add=1&card=${encodeURIComponent(store.cardId)}`,
      fullscreen: MODAL_FULLSCREEN,
      height: BOARD_BUTTON_CONFIG.modalHeight,
      callback: () => {
        scheduleReload({ invalidate: true });
      },
    });
    if (res && typeof res.catch === 'function') {
      res.catch(() => {});
    }
  } catch {
    // Silent no-op when Trello modal cannot be opened.
  }
}

function buildStatusSection() {
  const { selected, blockers } = store.neighborhood;
  if (!selected || blockers.length === 0) {
    return null;
  }

  const wrap = document.createElement('div');
  wrap.className = 'cs-status-wrap';

  const row = document.createElement('div');
  row.className = 'cs-status-row';

  const isBlocked = selected.badge === 'blocked';
  const pill = document.createElement('span');
  pill.className = isBlocked
    ? 'cs-status-pill cs-status-pill-danger'
    : 'cs-status-pill cs-status-pill-success';
  pill.appendChild(
    createIconSpan(isBlocked ? 'alertTriangle' : 'checkCircle', 'cs-pill-icon')
  );
  const pillLabel = document.createElement('span');
  pillLabel.textContent = isBlocked
    ? CARD_SECTION_COPY.blockedBadge
    : CARD_SECTION_COPY.readyBadge;
  pill.appendChild(pillLabel);
  row.appendChild(pill);

  if (isBlocked) {
    const divider = document.createElement('span');
    divider.className = 'cs-status-divider';
    divider.setAttribute('aria-hidden', 'true');
    row.appendChild(divider);

    const unresolvedBlockers = blockers.filter((b) => b.status !== 'resolved');
    const oldestWaitingDays = unresolvedBlockers.reduce(
      (max, b) => Math.max(max, b.waitingDays ?? 0),
      0
    );

    const waitingGroup = document.createElement('div');
    waitingGroup.className = 'cs-waiting-group';

    const waitingText = document.createElement('span');
    waitingText.className = 'cs-waiting-text';
    waitingText.textContent = `${CARD_SECTION_COPY.waitingPrefix} ${formatDays(oldestWaitingDays)}`;
    waitingGroup.appendChild(waitingText);

    const infoBtn = document.createElement('button');
    infoBtn.type = 'button';
    infoBtn.className = 'cs-info-btn';
    infoBtn.setAttribute('aria-label', CARD_SECTION_COPY.waitingInfoAriaLabel);
    infoBtn.setAttribute('aria-expanded', store.infoOpen ? 'true' : 'false');
    infoBtn.setAttribute('aria-controls', 'cs-waiting-info');
    infoBtn.appendChild(createIconSpan('info', 'cs-info-icon'));

    infoBtn.addEventListener('click', () => {
      store.infoOpen = !store.infoOpen;
      render();
      const refreshedBtn = rootEl?.querySelector('.cs-info-btn');
      refreshedBtn?.focus();
    });

    waitingGroup.appendChild(infoBtn);
    row.appendChild(waitingGroup);
  }

  wrap.appendChild(row);

  if (isBlocked && store.infoOpen) {
    const note = document.createElement('p');
    note.id = 'cs-waiting-info';
    note.className = 'cs-waiting-note';
    note.textContent = CARD_SECTION_COPY.waitingInfoText;
    wrap.appendChild(note);
  }

  return wrap;
}

/**
 * Renders a blocker or dependent row.
 * For dependents (`thisCard -> dependent`), the chip reflects the link status:
 * Overdue when this card is overdue, Waiting while unresolved, Resolved when this card is complete.
 */
function buildCardRow(item) {
  const card = item.card;
  const li = document.createElement('li');
  li.className = 'cs-card-row';

  li.appendChild(createIconSpan('card', 'cs-card-icon'));

  const info = document.createElement('div');
  info.className = 'cs-card-info';

  const titleEl = document.createElement('div');
  titleEl.className = 'cs-card-title';
  titleEl.textContent = card.title;
  titleEl.setAttribute('title', card.title);
  info.appendChild(titleEl);

  const listEl = document.createElement('div');
  listEl.className = 'cs-card-list-name';
  listEl.textContent = card.listName || '';
  if (card.listName) {
    listEl.setAttribute('title', card.listName);
  }
  info.appendChild(listEl);

  li.appendChild(info);

  const statusMeta =
    CARD_SECTION_STATUS_MAP[item.status] ?? CARD_SECTION_STATUS_MAP.waiting;
  const chip = document.createElement('span');
  chip.className = `cs-status-chip cs-status-chip-${statusMeta.tone}`;
  chip.textContent = statusMeta.label;
  li.appendChild(chip);

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'cs-open-btn';
  const openLabel = `${CARD_SECTION_COPY.openCardPrefix} ${card.title}`;
  openBtn.setAttribute('aria-label', openLabel);
  openBtn.setAttribute('title', openLabel);
  openBtn.appendChild(createIconSpan('externalLink', 'cs-open-icon'));
  openBtn.addEventListener('click', () => {
    openCard(card.id);
  });
  li.appendChild(openBtn);

  return li;
}

function buildRowsWithCap(items, isExpanded, onToggleExpand) {
  const sorted = sortItems(items);
  const cap = CARD_SECTION_LIMITS.rowCap;
  const hasMore = sorted.length > cap;
  const visible = isExpanded || !hasMore ? sorted : sorted.slice(0, cap);

  const frag = document.createDocumentFragment();

  const ul = document.createElement('ul');
  ul.className = 'cs-card-list';
  for (const item of visible) {
    ul.appendChild(buildCardRow(item));
  }
  frag.appendChild(ul);

  if (hasMore) {
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'cs-toggle-more-btn';
    toggleBtn.textContent = isExpanded
      ? CARD_SECTION_COPY.showLessLabel
      : CARD_SECTION_COPY.showMoreTemplate.replace(
          '{count}',
          String(sorted.length - cap)
        );
    toggleBtn.addEventListener('click', onToggleExpand);
    frag.appendChild(toggleBtn);
  }

  return frag;
}

function buildBlockersSection() {
  const blockers = store.neighborhood?.blockers ?? [];
  if (blockers.length === 0) {
    return null;
  }

  const section = document.createElement('section');
  section.className = 'cs-section';
  section.setAttribute('aria-labelledby', 'cs-blocked-by-heading');

  const heading = document.createElement('h2');
  heading.id = 'cs-blocked-by-heading';
  heading.className = 'cs-section-heading';
  heading.textContent = `${CARD_SECTION_COPY.blockedByHeading} (${blockers.length})`;
  section.appendChild(heading);

  section.appendChild(
    buildRowsWithCap(blockers, store.expandedBlockers, () => {
      store.expandedBlockers = !store.expandedBlockers;
      render();
    })
  );

  return section;
}

function buildDependentsAccordion() {
  const dependents = store.neighborhood?.dependents ?? [];
  if (dependents.length === 0) {
    return null;
  }

  const wrap = document.createElement('section');
  wrap.className = 'cs-accordion-wrap';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'cs-accordion-btn';
  trigger.setAttribute('aria-expanded', store.dependentsOpen ? 'true' : 'false');
  trigger.setAttribute('aria-controls', 'cs-dependents-panel');

  const left = document.createElement('span');
  left.className = 'cs-accordion-label';
  left.appendChild(createIconSpan('dependencies', 'cs-accordion-icon'));
  left.appendChild(
    document.createTextNode(`${CARD_SECTION_COPY.blocksPrefix} `)
  );

  const countSpan = document.createElement('span');
  countSpan.className = 'cs-accordion-count';
  countSpan.textContent = pluralize(
    dependents.length,
    CARD_SECTION_COPY.otherCardSingular,
    CARD_SECTION_COPY.otherCardPlural
  );
  left.appendChild(countSpan);

  trigger.appendChild(left);
  trigger.appendChild(createIconSpan('chevronRight', 'cs-accordion-chevron'));

  trigger.addEventListener('click', () => {
    store.dependentsOpen = !store.dependentsOpen;
    render();
    const refreshedTrigger = rootEl?.querySelector('.cs-accordion-btn');
    refreshedTrigger?.focus();
  });

  wrap.appendChild(trigger);

  const panel = document.createElement('div');
  panel.id = 'cs-dependents-panel';
  panel.className = 'cs-dependents-panel';
  panel.hidden = !store.dependentsOpen;

  if (store.dependentsOpen) {
    panel.appendChild(
      buildRowsWithCap(dependents, store.expandedDependents, () => {
        store.expandedDependents = !store.expandedDependents;
        render();
      })
    );
  }

  wrap.appendChild(panel);
  return wrap;
}

function buildFooterAddButton(labelText = CARD_SECTION_COPY.addDependencyLabel) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'cs-add-btn';
  btn.textContent = labelText;
  btn.addEventListener('click', openAddModalForCard);
  return btn;
}

function buildLoadingSkeleton() {
  const wrap = document.createElement('div');
  wrap.className = 'cs-skeleton-wrap';
  wrap.setAttribute('aria-hidden', 'true');

  const statusSkel = document.createElement('div');
  statusSkel.className = 'cs-skeleton-status';
  wrap.appendChild(statusSkel);

  for (let i = 0; i < 2; i += 1) {
    const rowSkel = document.createElement('div');
    rowSkel.className = 'cs-skeleton-row';
    wrap.appendChild(rowSkel);
  }

  return wrap;
}

function render() {
  if (!rootEl) return;
  rootEl.replaceChildren();
  rootEl.classList.toggle('is-updating', store.isUpdating);

  liveRegionEl = document.createElement('div');
  liveRegionEl.className = 'sr-only';
  liveRegionEl.setAttribute('aria-live', 'polite');
  liveRegionEl.textContent = getAnnouncementText();
  rootEl.appendChild(liveRegionEl);

  if (store.status === 'loading' && !store.hasLoadedOnce) {
    rootEl.appendChild(buildLoadingSkeleton());
    scheduleSizeTo();
    return;
  }

  if (store.status === 'error') {
    const errRow = document.createElement('div');
    errRow.className = 'cs-error-row';
    errRow.setAttribute('role', 'alert');

    const msg = document.createElement('span');
    msg.className = 'cs-error-text';
    msg.textContent = store.errorMessage || CARD_SECTION_COPY.errorMessage;
    errRow.appendChild(msg);

    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'cs-retry-btn';
    retryBtn.textContent = CARD_SECTION_COPY.retryLabel;
    retryBtn.addEventListener('click', () => {
      invalidateCache();
      store.hasLoadedOnce = false;
      loadCardSectionData({ forceRefresh: true });
    });
    errRow.appendChild(retryBtn);

    rootEl.appendChild(errRow);
    scheduleSizeTo();
    return;
  }

  if (store.status === 'empty' || !store.neighborhood?.selected) {
    const emptyWrap = document.createElement('div');
    emptyWrap.className = 'cs-empty-state';

    const emptyText = document.createElement('p');
    emptyText.className = 'cs-empty-text';
    emptyText.textContent = CARD_SECTION_COPY.emptyMessage;
    emptyWrap.appendChild(emptyText);

    emptyWrap.appendChild(buildFooterAddButton(CARD_SECTION_COPY.emptyActionLabel));
    rootEl.appendChild(emptyWrap);
    scheduleSizeTo();
    return;
  }

  const statusSection = buildStatusSection();
  if (statusSection) {
    rootEl.appendChild(statusSection);
    const hr = document.createElement('hr');
    hr.className = 'cs-divider';
    rootEl.appendChild(hr);
  }

  const blockersSection = buildBlockersSection();
  if (blockersSection) {
    rootEl.appendChild(blockersSection);
  }

  const dependentsSection = buildDependentsAccordion();
  if (dependentsSection) {
    rootEl.appendChild(dependentsSection);
  }

  const footer = document.createElement('div');
  footer.className = 'cs-footer';
  footer.appendChild(buildFooterAddButton(CARD_SECTION_COPY.addDependencyLabel));
  rootEl.appendChild(footer);

  revealBody();
  scheduleSizeTo();
}

async function resolveCurrentCardId() {
  if (isStubMode) {
    return getQueryParam('card');
  }
  if (!trelloClient || typeof trelloClient.card !== 'function') {
    return null;
  }
  const cardData = await trelloClient.card('id');
  return cardData?.id ?? null;
}

async function loadCardSectionData({ forceRefresh = false } = {}) {
  const reqId = store.requestId + 1;
  store.requestId = reqId;

  if (!store.hasLoadedOnce) {
    store.status = 'loading';
    store.isUpdating = false;
  } else {
    store.isUpdating = true;
  }
  store.errorMessage = '';
  render();
  announce(getAnnouncementText());

  try {
    if (!isStubMode && trelloClient?.getContext) {
      const ctx = trelloClient.getContext();
      applyTheme(ctx?.theme || ctx?.initialTheme);
    }

    const cardId = await resolveCurrentCardId();
    if (reqId !== store.requestId) return;

    if (!cardId) {
      store.cardId = null;
      store.neighborhood = null;
      store.isUpdating = false;
      store.hasLoadedOnce = true;
      store.status = 'empty';
      render();
      announce(getAnnouncementText());
      return;
    }

    store.cardId = cardId;
    const neighborhood = await getCardNeighborhood(cardId, { forceRefresh });
    if (reqId !== store.requestId) return;

    if (neighborhood?.error) {
      store.isUpdating = false;
      store.status = 'error';
      store.errorMessage = CARD_SECTION_COPY.errorMessage;
      render();
      announce(getAnnouncementText());
      return;
    }

    store.neighborhood = neighborhood;
    store.isUpdating = false;
    store.hasLoadedOnce = true;

    const totalLinks =
      (neighborhood?.blockers?.length ?? 0) +
      (neighborhood?.dependents?.length ?? 0);
    store.status =
      !neighborhood?.selected || totalLinks === 0 ? 'empty' : 'ready';
  } catch {
    if (reqId !== store.requestId) return;
    store.isUpdating = false;
    store.status = 'error';
    store.errorMessage = CARD_SECTION_COPY.errorMessage;
  }

  render();
  revealBody();
  announce(getAnnouncementText());
}

function scheduleReload({ invalidate = true } = {}) {
  if (reloadTimer) {
    clearTimeout(reloadTimer);
  }
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    if (invalidate) {
      invalidateCache();
    }
    loadCardSectionData({ forceRefresh: invalidate });
  }, CARD_SECTION_LIMITS.reloadDebounceMs);
}

function init() {
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && store.infoOpen) {
      event.preventDefault();
      store.infoOpen = false;
      render();
      const infoBtn = rootEl?.querySelector('.cs-info-btn');
      infoBtn?.focus();
    }
  });

  if (rootEl && typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => {
      scheduleSizeTo();
    });
    observer.observe(rootEl);
  }

  if (isStubMode) {
    applyTheme(getQueryParam('theme') || 'dark');
    loadCardSectionData();
    return;
  }

  if (typeof window !== 'undefined' && window.TrelloPowerUp?.iframe) {
    try {
      trelloClient = window.TrelloPowerUp.iframe({
        appKey: TRELLO_CONFIG.appKey,
        appName: TRELLO_CONFIG.appName,
        appAuthor: TRELLO_CONFIG.appAuthor,
      });
    } catch {
      trelloClient = null;
    }
  }

  if (!trelloClient) {
    applyTheme('dark');
    store.status = 'error';
    store.errorMessage = CARD_SECTION_COPY.errorMessage;
    render();
    return;
  }

  initDataSource(trelloClient);

  try {
    const ctx = trelloClient.getContext?.();
    applyTheme(ctx?.theme || ctx?.initialTheme);
    trelloClient.subscribeToThemeChanges?.((nextTheme) => {
      applyTheme(nextTheme);
    });
  } catch {
    applyTheme('dark');
  }

  window.addEventListener('focus', () => {
    if (store.hasLoadedOnce) {
      scheduleReload({ invalidate: true });
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (store.hasLoadedOnce && document.visibilityState === 'visible') {
      scheduleReload({ invalidate: true });
    }
  });

  if (typeof trelloClient.render === 'function') {
    trelloClient.render(() => {
      syncThemeFromContext();
      if (!store.hasLoadedOnce) {
        loadCardSectionData({ forceRefresh: false });
      } else {
        scheduleReload({ invalidate: true });
      }
    });
  } else {
    syncThemeFromContext();
    loadCardSectionData({ forceRefresh: false });
  }
}

init();
