import './styles/card-section.css';
import {
  BOARD_BUTTON_CONFIG,
  MODAL_FULLSCREEN,
  TRELLO_CONFIG,
} from './config/app.js';
import {
  CARD_SECTION_COPY,
  CARD_SECTION_LIMITS,
} from './config/cardSection.js';
import { DEFAULT_SETTINGS } from './config/settings.js';
import {
  getCardNeighborhood,
  init as initDataSource,
  invalidateCache,
  openCard,
} from './data/dataSource.js';
import {
  initSettingsStore,
  loadSettings,
} from './data/settingsStore.js';
import { applySectionSettings } from './selectors/settings.js';
import { renderDependencySection } from './ui/dependencySection.js';
import { pluralize } from './utils/formatters.js';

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

const rootEl = document.getElementById('root');
const isStubMode = isStubPreviewMode();

const store = {
  cardId: null,
  status: 'loading', // 'loading' | 'ready' | 'empty' | 'error'
  isUpdating: false,
  hasLoadedOnce: false,
  neighborhood: null,
  settings: { ...DEFAULT_SETTINGS },
  lastExpandBlocksDefault: DEFAULT_SETTINGS.expandBlocks,
  infoOpen: false,
  dependentsOpen: DEFAULT_SETTINGS.expandBlocks,
  expandedBlockers: false,
  expandedDependents: false,
  errorMessage: '',
  requestId: 0,
};

let trelloClient = null;
let liveRegionEl = null;
let sectionSlotEl = null;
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
    const vm = applySectionSettings(store.neighborhood, store.settings);
    const blockerText = pluralize(vm.blockers.length, 'blocker');
    const dependentText = pluralize(vm.dependents.length, 'dependent');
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

const sectionHandlers = {
  onOpenCard(cardId) {
    openCard(cardId);
  },
  onAddDependency() {
    openAddModalForCard();
  },
  onToggleInfo() {
    store.infoOpen = !store.infoOpen;
    render();
    const refreshedBtn = rootEl?.querySelector('.cs-info-btn');
    refreshedBtn?.focus();
  },
  onToggleDependents() {
    store.dependentsOpen = !store.dependentsOpen;
    render();
    const refreshedTrigger = rootEl?.querySelector('.cs-accordion-btn');
    refreshedTrigger?.focus();
  },
  onToggleExpandBlockers() {
    store.expandedBlockers = !store.expandedBlockers;
    render();
  },
  onToggleExpandDependents() {
    store.expandedDependents = !store.expandedDependents;
    render();
  },
};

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
    revealBody();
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
    revealBody();
    scheduleSizeTo();
    return;
  }

  sectionSlotEl = document.createElement('div');
  renderDependencySection(sectionSlotEl, {
    neighborhood: store.neighborhood,
    settings: store.settings,
    uiState: {
      infoOpen: store.infoOpen,
      dependentsOpen: store.dependentsOpen,
      expandedBlockers: store.expandedBlockers,
      expandedDependents: store.expandedDependents,
    },
    handlers: sectionHandlers,
  });
  rootEl.appendChild(sectionSlotEl);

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
    syncThemeFromContext();

    const [cardId, loadedSettings] = await Promise.all([
      resolveCurrentCardId(),
      loadSettings().catch(() => ({ ...DEFAULT_SETTINGS })),
    ]);
    if (reqId !== store.requestId) return;

    store.settings = loadedSettings;
    if (
      !store.hasLoadedOnce ||
      loadedSettings.expandBlocks !== store.lastExpandBlocksDefault
    ) {
      store.dependentsOpen = loadedSettings.expandBlocks;
      store.lastExpandBlocksDefault = loadedSettings.expandBlocks;
    }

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
  initSettingsStore(trelloClient);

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
