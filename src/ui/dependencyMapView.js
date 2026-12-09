import {
  MAP_COPY,
  MAP_EDGE_COLORS,
  MAP_FILTERS,
  MAP_LAYOUT_CONFIG,
  MAP_LEGEND_ITEMS,
  MAP_NODE_TONES,
  MAP_VIEW_MODES,
  MAP_ZOOM_CONFIG,
} from '../config/dependencyMap.js';
import {
  getNowMs,
  SNAPSHOT_CACHE_TTL_MS,
  TRELLO_DATA_COPY,
} from '../config/trelloData.js';
import {
  getCardNeighborhood,
  getDefaultMapCardId,
  getDependencyFilterOptions,
  invalidateCache,
  openCard,
  searchCards,
} from '../data/dataSource.js';
import { computeLayout } from '../selectors/mapLayout.js';
import {
  getAppState,
  setMapSelectedCardId,
  subscribeAppStore,
} from '../state/appStore.js';
import { getDataVersion, subscribeDataVersion } from '../state/dataVersion.js';
import { formatDays, pluralize } from '../utils/formatters.js';
import { openAddDependencyDialog } from './addDependencyDialog.js';
import { createCardCombobox } from './combobox.js';
import {
  buildFilterSelect,
  buildStatePanel,
  syncFilterSelectOptions,
} from './controls.js';
import { createIconSpan } from './icons.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function createSvgElement(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, val] of Object.entries(attrs)) {
    el.setAttribute(key, String(val));
  }
  return el;
}

function applyNodeToneVars(el, toneKey) {
  const tone = MAP_NODE_TONES[toneKey] ?? MAP_NODE_TONES.selected;
  el.style.setProperty('--map-node-border', tone.border);
  el.style.setProperty('--map-node-surface', tone.surface);
  el.style.setProperty('--map-node-glow', tone.glow);
  el.style.setProperty('--map-pill-bg', tone.pillBg);
  el.style.setProperty('--map-pill-border', tone.pillBorder);
  el.style.setProperty('--map-pill-text', tone.pillText);
}

function applyBadgeToneVars(el, toneKey) {
  const tone = MAP_NODE_TONES[toneKey] ?? MAP_NODE_TONES.selected;
  el.style.setProperty('--map-pill-bg', tone.pillBg);
  el.style.setProperty('--map-pill-border', tone.pillBorder);
  el.style.setProperty('--map-pill-text', tone.pillText);
}

function formatBlockerBadgeText(item) {
  if (item.status === 'resolved') {
    return MAP_COPY.badges.resolved;
  }
  if (item.status === 'overdue') {
    return MAP_COPY.badges.overdueTemplate.replace(
      '{days}',
      formatDays(item.overdueDays ?? 0)
    );
  }
  return MAP_COPY.badges.waitingTemplate.replace(
    '{days}',
    formatDays(item.waitingDays ?? 0)
  );
}

function getSelectedBadgeMeta(selected) {
  if (!selected) {
    return { text: '', tone: 'selected', icon: null };
  }
  if (selected.badge === 'blocked') {
    return {
      text: MAP_COPY.badges.blocked,
      tone: 'overdue',
      icon: 'alertTriangle',
    };
  }
  if (selected.badge === 'ready') {
    return {
      text: MAP_COPY.badges.ready,
      tone: 'resolved',
      icon: 'checkCircle',
    };
  }
  return {
    text: selected.card.listName || '',
    tone: 'selected',
    icon: null,
  };
}

function getStatusChipLabel(status) {
  if (status === 'overdue') return MAP_COPY.badges.overdueChip;
  if (status === 'resolved') return MAP_COPY.badges.resolved;
  return MAP_COPY.badges.waitingChip;
}

export function createDependencyMapView({ announce }) {
  const store = {
    viewMode: 'map', // 'map' | 'list'
    selectedCardId: getAppState().mapSelectedCardId,
    history: [],
    filters: {
      listId: 'all',
      status: 'all',
    },
    filterOptions: {
      lists: [],
    },
    optionsLoaded: false,
    neighborhood: null,
    expandedBlockers: false,
    expandedDependents: false,
    status: 'loading', // 'loading' | 'ready' | 'emptyBoard' | 'error'
    isUpdating: false,
    hasLoadedOnce: false,
    loadedVersion: getDataVersion(),
    loadedAtMs: 0,
    truncated: false,
    errorMessage: '',
    lastTransitionReason: 'load', // 'load' | 'recenter' | 'back'
    requestId: 0,
    panZoom: {
      x: 0,
      y: 0,
      scale: MAP_ZOOM_CONFIG.defaultScale,
    },
  };

  let rootEl = null;
  let segmentedBtns = new Map();
  let backBtnEl = null;
  let cardCombobox = null;
  let filterSelectEls = new Map();
  let mapControlsEl = null;
  let toolbarZoomControls = null;
  let floatingZoomControls = null;
  let bodySlotEl = null;
  let canvasViewportEl = null;
  let stageEl = null;
  let resizeObserver = null;
  let lastLayoutBounds = null;
  let lastSelectedPos = null;
  let lastCanvasSize = { width: 0, height: 0 };
  let isPanning = false;
  let activePointerId = null;
  let panStart = { x: 0, y: 0, originX: 0, originY: 0 };
  let pendingFitAfterRender = false;
  let animTimer = null;

  function isFiltered() {
    return store.filters.listId !== 'all' || store.filters.status !== 'all';
  }

  function matchesFilters(item) {
    if (
      store.filters.listId !== 'all' &&
      item.card.listName !== store.filters.listId
    ) {
      return false;
    }
    if (store.filters.status !== 'all' && item.status !== store.filters.status) {
      return false;
    }
    return true;
  }

  function getAnnouncement() {
    if (store.status === 'loading' && !store.hasLoadedOnce) {
      return MAP_COPY.loadingAnnouncement;
    }
    if (store.status === 'error') {
      return MAP_COPY.errorAnnouncement;
    }
    if (store.status === 'emptyBoard') {
      return MAP_COPY.emptyBoardAnnouncement;
    }
    if (store.neighborhood?.selected) {
      const title = store.neighborhood.selected.card.title;
      const blockerText = pluralize(
        store.neighborhood.blockers.length,
        'blocker'
      );
      const dependentText = pluralize(
        store.neighborhood.dependents.length,
        'dependent'
      );
      if (store.lastTransitionReason === 'recenter' || store.lastTransitionReason === 'back') {
        return `Centered on "${title}": ${blockerText}, ${dependentText}.`;
      }
      return `Dependency map loaded for "${title}": ${blockerText}, ${dependentText}.`;
    }
    return MAP_COPY.title;
  }

  function searchMapCards(params) {
    return searchCards({ ...params, context: 'map' });
  }

  function syncZoomControlGroup(controls) {
    if (!controls) return;
    controls.zoomLabelEl.textContent = `${Math.round(store.panZoom.scale * 100)}%`;
    controls.zoomOutBtnEl.disabled =
      store.panZoom.scale <= MAP_ZOOM_CONFIG.min + 0.001;
    controls.zoomInBtnEl.disabled =
      store.panZoom.scale >= MAP_ZOOM_CONFIG.max - 0.001;
  }

  function updateStageTransform({ animate = false } = {}) {
    syncZoomControlGroup(toolbarZoomControls);
    syncZoomControlGroup(floatingZoomControls);
    if (!stageEl) return;

    if (animTimer) {
      clearTimeout(animTimer);
      animTimer = null;
    }

    if (animate && !prefersReducedMotion()) {
      stageEl.classList.add('is-animated');
      animTimer = setTimeout(() => {
        stageEl?.classList.remove('is-animated');
        animTimer = null;
      }, 210);
    } else {
      stageEl.classList.remove('is-animated');
    }

    const { x, y, scale } = store.panZoom;
    stageEl.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }

  function fitToScreen({ animate = false } = {}) {
    if (!canvasViewportEl || !canvasViewportEl.isConnected || !lastLayoutBounds) return;
    const rect = canvasViewportEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const pad = MAP_LAYOUT_CONFIG.fitPadding;
    const availW = Math.max(80, rect.width - pad * 2);
    const availH = Math.max(80, rect.height - pad * 2);
    const scaleX = availW / Math.max(1, lastLayoutBounds.width);
    const scaleY = availH / Math.max(1, lastLayoutBounds.height);
    const rawScale = Math.min(scaleX, scaleY, MAP_LAYOUT_CONFIG.maxAutoFitScale);
    const scale = clamp(
      rawScale,
      MAP_ZOOM_CONFIG.fitMinScale,
      MAP_LAYOUT_CONFIG.maxAutoFitScale
    );

    const contentW = lastLayoutBounds.width * scale;
    const contentH = lastLayoutBounds.height * scale;

    let x;
    if (contentW <= rect.width || !lastSelectedPos) {
      x = (rect.width - contentW) / 2 - lastLayoutBounds.minX * scale;
    } else {
      const selectedCenterX = lastSelectedPos.x + lastSelectedPos.width / 2;
      x = rect.width / 2 - selectedCenterX * scale;
    }

    let y;
    if (contentH <= rect.height || !lastSelectedPos) {
      y = (rect.height - contentH) / 2 - lastLayoutBounds.minY * scale;
    } else {
      const selectedCenterY = lastSelectedPos.y + lastSelectedPos.height / 2;
      y = rect.height / 2 - selectedCenterY * scale;
    }

    store.panZoom = { x, y, scale };
    updateStageTransform({ animate });
  }

  function zoomByStep(delta, { focalPoint = null, animate = false } = {}) {
    const nextScale = clamp(
      Math.round((store.panZoom.scale + delta) * 100) / 100,
      MAP_ZOOM_CONFIG.min,
      MAP_ZOOM_CONFIG.max
    );
    if (Math.abs(nextScale - store.panZoom.scale) < 0.0001) return;

    let fx = 0;
    let fy = 0;
    if (focalPoint) {
      fx = focalPoint.x;
      fy = focalPoint.y;
    } else if (canvasViewportEl) {
      const rect = canvasViewportEl.getBoundingClientRect();
      fx = rect.width / 2;
      fy = rect.height / 2;
    }

    const worldX = (fx - store.panZoom.x) / store.panZoom.scale;
    const worldY = (fy - store.panZoom.y) / store.panZoom.scale;
    store.panZoom = {
      x: fx - worldX * nextScale,
      y: fy - worldY * nextScale,
      scale: nextScale,
    };
    updateStageTransform({ animate });
  }

  function syncToolbarControls() {
    for (const mode of MAP_VIEW_MODES) {
      const btn = segmentedBtns.get(mode.id);
      if (!btn) continue;
      const active = store.viewMode === mode.id;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      btn.classList.toggle('is-active', active);
    }

    if (backBtnEl) {
      backBtnEl.hidden = store.history.length === 0;
    }

    if (mapControlsEl) {
      mapControlsEl.hidden = store.viewMode !== 'map';
    }

    if (cardCombobox) {
      const selectedCard = store.neighborhood?.selected?.card ?? null;
      cardCombobox.setSelectedCard(
        selectedCard
          ? {
              id: selectedCard.id,
              title: selectedCard.title,
              listName: selectedCard.listName,
            }
          : null
      );
    }

    for (const filterDef of MAP_FILTERS) {
      const selectEl = filterSelectEls.get(filterDef.id);
      if (!selectEl) continue;
      const dynamicOptions =
        filterDef.source === 'lists'
          ? store.filterOptions.lists
          : filterDef.options ?? [];

      syncFilterSelectOptions(selectEl, {
        label: filterDef.label,
        allLabel: MAP_COPY.allOptionLabel,
        options: dynamicOptions,
        currentValue: store.filters[filterDef.id],
      });
    }

    updateStageTransform({ animate: false });
  }

  function buildHeader() {
    const header = document.createElement('div');
    header.className = 'deps-header map-header';

    const titleGroup = document.createElement('div');
    const h2 = document.createElement('h2');
    h2.className = 'page-title';
    h2.textContent = MAP_COPY.title;

    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle';
    subtitle.textContent = MAP_COPY.subtitle;

    titleGroup.appendChild(h2);
    titleGroup.appendChild(subtitle);
    header.appendChild(titleGroup);

    const segmented = document.createElement('div');
    segmented.className = 'map-segmented-control';
    segmented.setAttribute('role', 'group');
    segmented.setAttribute('aria-label', MAP_COPY.viewSwitchAriaLabel);
    segmentedBtns = new Map();

    for (const mode of MAP_VIEW_MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-segment-btn';
      btn.setAttribute('aria-pressed', store.viewMode === mode.id ? 'true' : 'false');
      if (store.viewMode === mode.id) {
        btn.classList.add('is-active');
      }
      btn.appendChild(createIconSpan(mode.icon, 'map-segment-icon'));
      const label = document.createElement('span');
      label.textContent = mode.label;
      btn.appendChild(label);

      btn.addEventListener('click', () => {
        if (store.viewMode === mode.id) return;
        store.viewMode = mode.id;
        syncToolbarControls();
        if (store.viewMode === 'map') {
          pendingFitAfterRender = true;
        }
        renderBody();
      });

      segmentedBtns.set(mode.id, btn);
      segmented.appendChild(btn);
    }

    header.appendChild(segmented);
    return header;
  }

  function handleFitClick() {
    fitToScreen({ animate: true });
  }

  function handleZoomOutClick() {
    zoomByStep(-MAP_ZOOM_CONFIG.step, { animate: true });
  }

  function handleZoomInClick() {
    zoomByStep(MAP_ZOOM_CONFIG.step, { animate: true });
  }

  function buildFitAndZoomControls({ iconOnlyFit = false, className = '' } = {}) {
    const container = document.createElement('div');
    container.className = className;

    const fitBtn = document.createElement('button');
    fitBtn.type = 'button';
    fitBtn.className = iconOnlyFit ? 'map-icon-btn map-fit-icon-btn' : 'map-fit-btn';
    fitBtn.setAttribute('aria-label', MAP_COPY.fitLabel);
    if (iconOnlyFit) {
      fitBtn.setAttribute('title', MAP_COPY.fitLabel);
    }
    fitBtn.appendChild(createIconSpan('expand', 'map-tool-icon'));
    if (!iconOnlyFit) {
      const fitLabel = document.createElement('span');
      fitLabel.textContent = MAP_COPY.fitLabel;
      fitBtn.appendChild(fitLabel);
    }
    fitBtn.addEventListener('click', handleFitClick);
    container.appendChild(fitBtn);

    const zoomGroup = document.createElement('div');
    zoomGroup.className = 'map-zoom-group';

    const zoomOutBtnEl = document.createElement('button');
    zoomOutBtnEl.type = 'button';
    zoomOutBtnEl.className = 'map-zoom-btn';
    zoomOutBtnEl.setAttribute('aria-label', MAP_COPY.zoomOutLabel);
    zoomOutBtnEl.appendChild(createIconSpan('minus', 'map-zoom-icon'));
    zoomOutBtnEl.addEventListener('click', handleZoomOutClick);

    const zoomLabelEl = document.createElement('span');
    zoomLabelEl.className = 'map-zoom-value';
    zoomLabelEl.textContent = `${Math.round(store.panZoom.scale * 100)}%`;

    const zoomInBtnEl = document.createElement('button');
    zoomInBtnEl.type = 'button';
    zoomInBtnEl.className = 'map-zoom-btn';
    zoomInBtnEl.setAttribute('aria-label', MAP_COPY.zoomInLabel);
    zoomInBtnEl.appendChild(createIconSpan('plus', 'map-zoom-icon'));
    zoomInBtnEl.addEventListener('click', handleZoomInClick);

    zoomGroup.appendChild(zoomOutBtnEl);
    zoomGroup.appendChild(zoomLabelEl);
    zoomGroup.appendChild(zoomInBtnEl);
    container.appendChild(zoomGroup);

    const controlRefs = {
      container,
      fitBtn,
      zoomOutBtnEl,
      zoomLabelEl,
      zoomInBtnEl,
    };
    syncZoomControlGroup(controlRefs);
    return controlRefs;
  }

  function buildToolbar() {
    const toolbar = document.createElement('div');
    toolbar.className = 'map-toolbar';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'map-toolbar-left';

    backBtnEl = document.createElement('button');
    backBtnEl.type = 'button';
    backBtnEl.className = 'map-icon-btn map-back-btn';
    backBtnEl.setAttribute('aria-label', MAP_COPY.backLabel);
    backBtnEl.setAttribute('title', MAP_COPY.backLabel);
    backBtnEl.appendChild(createIconSpan('arrowLeft', 'map-tool-icon'));
    backBtnEl.hidden = store.history.length === 0;
    backBtnEl.addEventListener('click', () => {
      if (store.history.length === 0) return;
      const previousId = store.history.pop();
      if (!previousId) return;
      selectCardById(previousId, { pushHistory: false, reason: 'back' });
    });
    leftGroup.appendChild(backBtnEl);

    cardCombobox = createCardCombobox({
      id: 'map-card-picker',
      ariaLabel: MAP_COPY.cardPickerAriaLabel,
      ariaRequired: false,
      clearOnInput: false,
      wrapperClassName: 'map-card-combobox',
      placeholder: MAP_COPY.cardPickerPlaceholder,
      selectedCard: store.neighborhood?.selected?.card ?? null,
      searchFn: searchMapCards,
      onSelect: (card) => {
        if (!card || card.id === store.selectedCardId) return;
        selectCardById(card.id, { pushHistory: true, reason: 'recenter' });
      },
    });
    leftGroup.appendChild(cardCombobox.element);

    filterSelectEls = new Map();
    for (const filterDef of MAP_FILTERS) {
      const { element, selectEl } = buildFilterSelect({
        label: filterDef.label,
        onChange: (value) => {
          store.filters[filterDef.id] = value;
          renderBody();
        },
      });
      filterSelectEls.set(filterDef.id, selectEl);
      leftGroup.appendChild(element);
    }

    toolbar.appendChild(leftGroup);

    toolbarZoomControls = buildFitAndZoomControls({
      iconOnlyFit: false,
      className: 'map-toolbar-right',
    });
    mapControlsEl = toolbarZoomControls.container;
    mapControlsEl.hidden = store.viewMode !== 'map';

    toolbar.appendChild(mapControlsEl);
    syncToolbarControls();
    return toolbar;
  }

  function buildOpenCardButton(cardTitle, cardId) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-node-open-btn';
    const label = `${MAP_COPY.openCardPrefix} ${cardTitle} ${MAP_COPY.openCardSuffix}`;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    btn.appendChild(createIconSpan('externalLink', 'map-node-open-icon'));

    btn.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    btn.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.stopPropagation();
      }
    });
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      openCard(cardId);
    });

    return btn;
  }

  function buildNodeElement({
    role,
    item,
    selectedTitle,
    pos,
    toneKey,
    badgeText,
    badgeIcon,
    badgeTone,
    isCycle,
    isDimmed,
  }) {
    const isSelected = role === 'selected';
    const card = item.card;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `map-node map-node-${role}`;
    if (isSelected) {
      btn.classList.add('is-selected');
    }
    if (isDimmed) {
      btn.classList.add('is-dimmed');
    }

    btn.style.left = `${pos.x}px`;
    btn.style.top = `${pos.y}px`;
    btn.style.width = `${pos.width}px`;
    btn.style.height = `${pos.height}px`;
    applyNodeToneVars(btn, toneKey);

    let ariaDesc;
    const cycleMention = isCycle ? ', circular dependency' : '';
    if (isSelected) {
      ariaDesc = `${card.title}, selected card, ${badgeText}.`;
    } else if (role === 'blocker') {
      const statusDetail =
        item.status === 'overdue'
          ? `overdue (${formatDays(item.overdueDays ?? 0)})`
          : item.status === 'waiting'
            ? `waiting (${formatDays(item.waitingDays ?? 0)})`
            : 'resolved';
      ariaDesc = `${card.title}, blocks ${selectedTitle}, ${statusDetail}${cycleMention}. Press Enter to center the map on this card.`;
    } else {
      const listPart = card.listName ? `, in list ${card.listName}` : '';
      ariaDesc = `${card.title}, depends on ${selectedTitle}${listPart}${cycleMention}. Press Enter to center the map on this card.`;
    }
    btn.setAttribute('aria-label', ariaDesc);

    const iconWrap = createIconSpan('card', 'map-node-card-icon');
    btn.appendChild(iconWrap);

    const body = document.createElement('div');
    body.className = 'map-node-body';

    const titleEl = document.createElement('div');
    titleEl.className = 'map-node-title';
    titleEl.textContent = card.title;
    titleEl.setAttribute('title', card.title);
    body.appendChild(titleEl);

    const metaRow = document.createElement('div');
    metaRow.className = 'map-node-meta';

    if (badgeText) {
      const pill = document.createElement('span');
      pill.className = 'map-node-badge';
      if (badgeTone && badgeTone !== toneKey) {
        applyBadgeToneVars(pill, badgeTone);
      }
      if (badgeIcon) {
        pill.appendChild(createIconSpan(badgeIcon, 'map-node-badge-icon'));
      }
      const badgeLabel = document.createElement('span');
      badgeLabel.className = 'map-node-badge-text';
      badgeLabel.textContent = badgeText;
      pill.appendChild(badgeLabel);
      metaRow.appendChild(pill);
    }

    if (isCycle) {
      const warn = createIconSpan('alertTriangle', 'map-node-cycle-icon');
      warn.setAttribute('title', MAP_COPY.circularWarningTooltip);
      metaRow.appendChild(warn);
    }

    body.appendChild(metaRow);
    btn.appendChild(body);

    btn.appendChild(buildOpenCardButton(card.title, card.id));

    btn.addEventListener('click', () => {
      if (isSelected) return;
      selectCardById(card.id, { pushHistory: true, reason: 'recenter' });
    });

    return btn;
  }

  function buildExpandNode({ count, side, pos, onExpand }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'map-node map-node-more';
    btn.style.left = `${pos.x}px`;
    btn.style.top = `${pos.y}px`;
    btn.style.width = `${pos.width}px`;
    btn.style.height = `${pos.height}px`;
    btn.textContent = MAP_COPY.expandMoreTemplate.replace('{count}', String(count));
    btn.setAttribute(
      'aria-label',
      MAP_COPY.expandSideAriaTemplate
        .replace('{count}', String(count))
        .replace('{side}', side)
    );
    btn.addEventListener('click', onExpand);
    return btn;
  }

  function buildEdgesSvg({ layout, blockerItems, dependentItems }) {
    const totalW = Math.max(1, layout.bounds.maxX + 20);
    const totalH = Math.max(1, layout.bounds.maxY + 20);

    const svg = createSvgElement('svg', {
      class: 'map-edges-svg',
      width: totalW,
      height: totalH,
      viewBox: `0 0 ${totalW} ${totalH}`,
      'aria-hidden': 'true',
    });

    const defs = createSvgElement('defs');

    function createArrowMarker(id, color) {
      const marker = createSvgElement('marker', {
        id,
        viewBox: '0 0 10 10',
        refX: '8.5',
        refY: '5',
        markerWidth: '6.5',
        markerHeight: '6.5',
        orient: 'auto',
      });
      const head = createSvgElement('path', {
        d: 'M 1.5 1.5 L 8.5 5 L 1.5 8.5',
        fill: 'none',
        stroke: color,
        'stroke-width': '1.8',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
      marker.appendChild(head);
      return marker;
    }

    defs.appendChild(
      createArrowMarker('cd-map-arrow-unresolved', MAP_EDGE_COLORS.unresolved)
    );
    defs.appendChild(
      createArrowMarker('cd-map-arrow-resolved', MAP_EDGE_COLORS.resolved)
    );
    svg.appendChild(defs);

    const filtering = isFiltered();

    for (let i = 0; i < blockerItems.length; i += 1) {
      const edge = layout.blockerEdges[i];
      const item = blockerItems[i];
      if (!edge || !item) continue;

      const resolved = item.status === 'resolved';
      const dimmed = filtering && !matchesFilters(item);
      const attrs = {
        d: edge.d,
        fill: 'none',
        stroke: resolved ? MAP_EDGE_COLORS.resolved : MAP_EDGE_COLORS.unresolved,
        'stroke-width': resolved ? '1.75' : '2',
        'stroke-linecap': 'round',
        'marker-end': resolved
          ? 'url(#cd-map-arrow-resolved)'
          : 'url(#cd-map-arrow-unresolved)',
      };
      if (resolved) {
        attrs['stroke-dasharray'] = '5 5';
      }
      if (dimmed) {
        attrs.opacity = '0.35';
      }
      svg.appendChild(createSvgElement('path', attrs));
    }

    for (let i = 0; i < dependentItems.length; i += 1) {
      const edge = layout.dependentEdges[i];
      const item = dependentItems[i];
      if (!edge || !item) continue;

      const resolved = item.status === 'resolved';
      const dimmed = filtering && !matchesFilters(item);
      const attrs = {
        d: edge.d,
        fill: 'none',
        stroke: resolved ? MAP_EDGE_COLORS.resolved : MAP_EDGE_COLORS.unresolved,
        'stroke-width': resolved ? '1.75' : '2',
        'stroke-linecap': 'round',
        'marker-end': resolved
          ? 'url(#cd-map-arrow-resolved)'
          : 'url(#cd-map-arrow-unresolved)',
      };
      if (resolved) {
        attrs['stroke-dasharray'] = '5 5';
      }
      if (dimmed) {
        attrs.opacity = '0.35';
      }
      svg.appendChild(createSvgElement('path', attrs));
    }

    return svg;
  }

  function buildLegendArrowSvg(isDashed) {
    const svg = createSvgElement('svg', {
      class: 'map-legend-arrow-svg',
      width: '24',
      height: '12',
      viewBox: '0 0 24 12',
      'aria-hidden': 'true',
    });
    const color = isDashed ? MAP_EDGE_COLORS.resolved : MAP_EDGE_COLORS.unresolved;
    const lineAttrs = {
      x1: '1',
      y1: '6',
      x2: '19',
      y2: '6',
      stroke: color,
      'stroke-width': '1.8',
      'stroke-linecap': 'round',
    };
    if (isDashed) {
      lineAttrs['stroke-dasharray'] = '3.5 3.5';
    }
    svg.appendChild(createSvgElement('line', lineAttrs));
    svg.appendChild(
      createSvgElement('path', {
        d: 'M 15.5 2.5 L 20.5 6 L 15.5 9.5',
        fill: 'none',
        stroke: color,
        'stroke-width': '1.8',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      })
    );
    return svg;
  }

  function buildLegendBar() {
    const bar = document.createElement('div');
    bar.className = 'map-legend-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Map legend');

    const prefix = document.createElement('span');
    prefix.className = 'map-legend-prefix';
    prefix.textContent = MAP_COPY.legendPrefix;
    bar.appendChild(prefix);

    const list = document.createElement('div');
    list.className = 'map-legend-items';

    for (const item of MAP_LEGEND_ITEMS) {
      const entry = document.createElement('div');
      entry.className = 'map-legend-item';

      if (item.kind === 'swatch') {
        const swatch = document.createElement('span');
        swatch.className = 'map-legend-swatch';
        swatch.setAttribute('aria-hidden', 'true');
        const tone = MAP_NODE_TONES[item.tone] ?? MAP_NODE_TONES.selected;
        swatch.style.setProperty('--swatch-border', tone.border);
        swatch.style.setProperty('--swatch-bg', tone.surface);
        entry.appendChild(swatch);
      } else {
        entry.appendChild(buildLegendArrowSvg(item.style === 'dashed'));
      }

      const label = document.createElement('span');
      label.className = 'map-legend-label';
      label.textContent = item.label;
      entry.appendChild(label);

      list.appendChild(entry);
    }

    bar.appendChild(list);
    return bar;
  }

  function buildMapSkeletonCanvas() {
    const panel = document.createElement('div');
    panel.className = 'map-canvas-panel';
    panel.setAttribute('aria-hidden', 'true');

    const skeletonGrid = document.createElement('div');
    skeletonGrid.className = 'map-skeleton-stage';

    const colCounts = [2, 1, 3];
    for (const count of colCounts) {
      const col = document.createElement('div');
      col.className = 'map-skeleton-col';
      for (let i = 0; i < count; i += 1) {
        const node = document.createElement('div');
        node.className = 'map-skeleton-node';
        col.appendChild(node);
      }
      skeletonGrid.appendChild(col);
    }

    panel.appendChild(skeletonGrid);
    return panel;
  }

  function attachCanvasInteractions(canvas) {
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      if (event.target.closest('button')) return;
      isPanning = true;
      activePointerId = event.pointerId;
      panStart = {
        x: event.clientX,
        y: event.clientY,
        originX: store.panZoom.x,
        originY: store.panZoom.y,
      };
      canvas.classList.add('is-panning');
      canvas.setPointerCapture?.(event.pointerId);
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!isPanning || event.pointerId !== activePointerId) return;
      store.panZoom = {
        ...store.panZoom,
        x: panStart.originX + (event.clientX - panStart.x),
        y: panStart.originY + (event.clientY - panStart.y),
      };
      updateStageTransform({ animate: false });
    });

    function endPan(event) {
      if (!isPanning || event.pointerId !== activePointerId) return;
      isPanning = false;
      activePointerId = null;
      canvas.classList.remove('is-panning');
      if (canvas.hasPointerCapture?.(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    }

    canvas.addEventListener('pointerup', endPan);
    canvas.addEventListener('pointercancel', endPan);

    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        if (event.ctrlKey || event.metaKey) {
          const rect = canvas.getBoundingClientRect();
          const focalPoint = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
          };
          const factor = event.deltaY < 0 ? 1.08 : 1 / 1.08;
          const nextScale = clamp(
            store.panZoom.scale * factor,
            MAP_ZOOM_CONFIG.min,
            MAP_ZOOM_CONFIG.max
          );
          if (Math.abs(nextScale - store.panZoom.scale) < 0.0001) return;
          const worldX = (focalPoint.x - store.panZoom.x) / store.panZoom.scale;
          const worldY = (focalPoint.y - store.panZoom.y) / store.panZoom.scale;
          store.panZoom = {
            x: focalPoint.x - worldX * nextScale,
            y: focalPoint.y - worldY * nextScale,
            scale: nextScale,
          };
          updateStageTransform({ animate: false });
          return;
        }

        store.panZoom = {
          ...store.panZoom,
          x: store.panZoom.x - event.deltaX,
          y: store.panZoom.y - event.deltaY,
        };
        updateStageTransform({ animate: false });
      },
      { passive: false }
    );

    canvas.addEventListener('keydown', (event) => {
      if (event.target !== canvas) return;
      const panStep = MAP_ZOOM_CONFIG.keyboardPanStep;

      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        store.panZoom = { ...store.panZoom, x: store.panZoom.x + panStep };
        updateStageTransform({ animate: false });
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        store.panZoom = { ...store.panZoom, x: store.panZoom.x - panStep };
        updateStageTransform({ animate: false });
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        store.panZoom = { ...store.panZoom, y: store.panZoom.y + panStep };
        updateStageTransform({ animate: false });
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        store.panZoom = { ...store.panZoom, y: store.panZoom.y - panStep };
        updateStageTransform({ animate: false });
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        zoomByStep(MAP_ZOOM_CONFIG.step, { animate: true });
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        zoomByStep(-MAP_ZOOM_CONFIG.step, { animate: true });
      } else if (event.key === '0') {
        event.preventDefault();
        fitToScreen({ animate: true });
      }
    });
  }

  function observeCanvasResize(canvas) {
    if (animTimer) {
      clearTimeout(animTimer);
      animTimer = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (typeof ResizeObserver === 'undefined') return;

    resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (width <= 0 || height <= 0) return;
      if (width === lastCanvasSize.width && height === lastCanvasSize.height) {
        return;
      }
      lastCanvasSize = { width, height };
      fitToScreen({ animate: false });
    });
    resizeObserver.observe(canvas);
  }

  function renderMapView() {
    const { selected, blockers, dependents } = store.neighborhood;
    const cap = MAP_LAYOUT_CONFIG.sideCap;

    const hasHiddenBlockers = !store.expandedBlockers && blockers.length > cap;
    const shownBlockers = hasHiddenBlockers ? blockers.slice(0, cap) : blockers;
    const blockerSlotsCount = shownBlockers.length + (hasHiddenBlockers ? 1 : 0);

    const hasHiddenDependents =
      !store.expandedDependents && dependents.length > cap;
    const shownDependents = hasHiddenDependents
      ? dependents.slice(0, cap)
      : dependents;
    const dependentSlotsCount =
      shownDependents.length + (hasHiddenDependents ? 1 : 0);

    const layout = computeLayout({
      blockerCount: blockerSlotsCount,
      dependentCount: dependentSlotsCount,
      nodeW: MAP_LAYOUT_CONFIG.nodeWidth,
      nodeH: MAP_LAYOUT_CONFIG.nodeHeight,
      gapX: MAP_LAYOUT_CONFIG.gapX,
      gapY: MAP_LAYOUT_CONFIG.gapY,
    });
    lastLayoutBounds = layout.bounds;
    lastSelectedPos = layout.selected;

    const blockerIdSet = new Set(blockers.map((b) => b.card.id));
    const dependentIdSet = new Set(dependents.map((d) => d.card.id));
    const cycleIds = new Set(
      [...blockerIdSet].filter((id) => dependentIdSet.has(id))
    );

    const canvasWrap = document.createElement('div');
    canvasWrap.className = store.isUpdating
      ? 'map-canvas-panel is-updating'
      : 'map-canvas-panel';
    canvasWrap.tabIndex = 0;
    canvasWrap.setAttribute('role', 'region');
    canvasWrap.setAttribute('aria-label', MAP_COPY.canvasAriaLabel);
    canvasWrap.setAttribute('aria-describedby', 'cd-map-canvas-hint');
    canvasViewportEl = canvasWrap;

    const hint = document.createElement('span');
    hint.id = 'cd-map-canvas-hint';
    hint.className = 'sr-only';
    hint.textContent = MAP_COPY.canvasHint;
    canvasWrap.appendChild(hint);

    const stage = document.createElement('div');
    stage.className = 'map-stage';
    stageEl = stage;

    stage.appendChild(
      buildEdgesSvg({
        layout,
        blockerItems: shownBlockers,
        dependentItems: shownDependents,
      })
    );

    const filtering = isFiltered();
    const selectedTitle = selected.card.title;

    // 1. Blocker nodes (top to bottom)
    for (let i = 0; i < shownBlockers.length; i += 1) {
      const item = shownBlockers[i];
      const pos = layout.blockers[i];
      const badgeText = formatBlockerBadgeText(item);
      const dimmed = filtering && !matchesFilters(item);

      stage.appendChild(
        buildNodeElement({
          role: 'blocker',
          item,
          selectedTitle,
          pos,
          toneKey: item.status,
          badgeText,
          badgeIcon: item.status === 'resolved' ? 'checkCircle' : null,
          badgeTone: item.status,
          isCycle: cycleIds.has(item.card.id),
          isDimmed: dimmed,
        })
      );
    }

    if (hasHiddenBlockers) {
      const hiddenCount = blockers.length - cap;
      stage.appendChild(
        buildExpandNode({
          count: hiddenCount,
          side: 'blockers',
          pos: layout.blockers[cap],
          onExpand: () => {
            store.expandedBlockers = true;
            renderBody();
          },
        })
      );
    }

    // 2. Selected card node (center)
    const selectedBadge = getSelectedBadgeMeta(selected);
    stage.appendChild(
      buildNodeElement({
        role: 'selected',
        item: { card: selected.card },
        selectedTitle,
        pos: layout.selected,
        toneKey: 'selected',
        badgeText: selectedBadge.text,
        badgeIcon: selectedBadge.icon,
        badgeTone: selectedBadge.tone,
        isCycle: false,
        isDimmed: false,
      })
    );

    // 3. Dependent nodes (top to bottom)
    for (let i = 0; i < shownDependents.length; i += 1) {
      const item = shownDependents[i];
      const pos = layout.dependents[i];
      const dimmed = filtering && !matchesFilters(item);

      stage.appendChild(
        buildNodeElement({
          role: 'dependent',
          item,
          selectedTitle,
          pos,
          toneKey: 'dependent',
          badgeText: item.card.listName || '',
          badgeIcon: null,
          badgeTone: 'dependent',
          isCycle: cycleIds.has(item.card.id),
          isDimmed: dimmed,
        })
      );
    }

    if (hasHiddenDependents) {
      const hiddenCount = dependents.length - cap;
      stage.appendChild(
        buildExpandNode({
          count: hiddenCount,
          side: 'dependents',
          pos: layout.dependents[cap],
          onExpand: () => {
            store.expandedDependents = true;
            renderBody();
          },
        })
      );
    }

    canvasWrap.appendChild(stage);

    if (blockers.length === 0 && dependents.length === 0) {
      const noLinksBar = document.createElement('div');
      noLinksBar.className = 'map-no-links-banner';

      const msg = document.createElement('span');
      msg.className = 'map-no-links-text';
      msg.textContent = MAP_COPY.noCardLinksMessage;
      noLinksBar.appendChild(msg);

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'primary-action-btn map-no-links-btn';
      addBtn.appendChild(createIconSpan('plus', 'btn-icon'));
      const btnText = document.createElement('span');
      btnText.textContent = MAP_COPY.addButtonLabel;
      addBtn.appendChild(btnText);
      addBtn.addEventListener('click', () => {
        openAddDependencyDialog({ primaryCardId: selected.card.id });
      });
      noLinksBar.appendChild(addBtn);

      canvasWrap.appendChild(noLinksBar);
    }

    if (store.truncated) {
      const notice = document.createElement('p');
      notice.className = 'truncation-notice map-truncation-notice';
      notice.textContent = TRELLO_DATA_COPY.truncationNotice;
      canvasWrap.appendChild(notice);
    }

    floatingZoomControls = buildFitAndZoomControls({
      iconOnlyFit: true,
      className: 'map-canvas-floating-controls',
    });
    floatingZoomControls.container.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    canvasWrap.appendChild(floatingZoomControls.container);

    attachCanvasInteractions(canvasWrap);
    observeCanvasResize(canvasWrap);

    bodySlotEl.appendChild(canvasWrap);
    bodySlotEl.appendChild(buildLegendBar());

    if (pendingFitAfterRender) {
      pendingFitAfterRender = false;
      requestAnimationFrame(() => {
        fitToScreen({ animate: store.lastTransitionReason !== 'load' });
      });
    } else {
      updateStageTransform({ animate: false });
    }
  }

  function renderListSection({ title, items, emptyMessage, role, cycleIds }) {
    const filtering = isFiltered();
    const visibleItems = filtering ? items.filter(matchesFilters) : items;

    const section = document.createElement('section');
    section.className = 'map-list-section';

    const headerRow = document.createElement('div');
    headerRow.className = 'map-list-section-header';

    const heading = document.createElement('h3');
    heading.className = 'map-list-section-title';
    heading.textContent = `${title} (${visibleItems.length})`;
    headerRow.appendChild(heading);

    if (filtering) {
      const note = document.createElement('span');
      note.className = 'map-list-filter-note';
      note.textContent = MAP_COPY.listView.shownTemplate
        .replace('{shown}', String(visibleItems.length))
        .replace('{total}', String(items.length));
      headerRow.appendChild(note);
    }

    section.appendChild(headerRow);

    if (visibleItems.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'map-list-empty-note';
      empty.textContent =
        items.length > 0 && filtering ? MAP_COPY.listView.filteredEmpty : emptyMessage;
      section.appendChild(empty);
      return section;
    }

    const ul = document.createElement('ul');
    ul.className = 'map-list-ul';

    for (const item of visibleItems) {
      const li = document.createElement('li');
      li.className = 'map-list-item';

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = 'map-list-row-btn';
      const relationVerb =
        role === 'blocker' ? 'blocks selected card' : 'depends on selected card';
      const cycleSuffix = cycleIds.has(item.card.id) ? ', circular dependency' : '';
      mainBtn.setAttribute(
        'aria-label',
        `${item.card.title}, ${item.card.listName || ''}, ${getStatusChipLabel(item.status)}, ${relationVerb}${cycleSuffix}. Press Enter to center on this card.`
      );

      mainBtn.appendChild(createIconSpan('card', 'map-list-card-icon'));

      const textWrap = document.createElement('div');
      textWrap.className = 'map-list-text';

      const titleEl = document.createElement('span');
      titleEl.className = 'map-list-title';
      titleEl.textContent = item.card.title;

      const listEl = document.createElement('span');
      listEl.className = 'map-list-sub';
      listEl.textContent = item.card.listName || '';

      textWrap.appendChild(titleEl);
      textWrap.appendChild(listEl);
      mainBtn.appendChild(textWrap);

      if (cycleIds.has(item.card.id)) {
        const cycleIcon = createIconSpan('alertTriangle', 'map-node-cycle-icon');
        cycleIcon.setAttribute('title', MAP_COPY.circularWarningTooltip);
        mainBtn.appendChild(cycleIcon);
      }

      const chip = document.createElement('span');
      chip.className = 'map-node-badge map-list-status-chip';
      applyBadgeToneVars(chip, item.status);
      chip.textContent = getStatusChipLabel(item.status);
      mainBtn.appendChild(chip);

      mainBtn.addEventListener('click', () => {
        selectCardById(item.card.id, { pushHistory: true, reason: 'recenter' });
      });

      const openBtn = buildOpenCardButton(item.card.title, item.card.id);
      openBtn.classList.add('map-list-open-btn');

      li.appendChild(mainBtn);
      li.appendChild(openBtn);
      ul.appendChild(li);
    }

    section.appendChild(ul);
    return section;
  }

  function renderListView() {
    const { selected, blockers, dependents } = store.neighborhood;
    const panel = document.createElement('div');
    panel.className = store.isUpdating
      ? 'map-list-panel is-updating'
      : 'map-list-panel';

    const selectedHeader = document.createElement('div');
    selectedHeader.className = 'map-list-selected-header';

    const selectedInfo = document.createElement('div');
    selectedInfo.className = 'map-list-selected-info';
    selectedInfo.appendChild(createIconSpan('card', 'map-list-selected-icon'));

    const selectedTitle = document.createElement('div');
    selectedTitle.className = 'map-list-selected-title';
    selectedTitle.textContent = selected.card.title;
    selectedInfo.appendChild(selectedTitle);

    const selectedBadgeMeta = getSelectedBadgeMeta(selected);
    if (selectedBadgeMeta.text) {
      const badge = document.createElement('span');
      badge.className = 'map-node-badge';
      applyBadgeToneVars(badge, selectedBadgeMeta.tone);
      if (selectedBadgeMeta.icon) {
        badge.appendChild(
          createIconSpan(selectedBadgeMeta.icon, 'map-node-badge-icon')
        );
      }
      const badgeText = document.createElement('span');
      badgeText.textContent = selectedBadgeMeta.text;
      badge.appendChild(badgeText);
      selectedInfo.appendChild(badge);
    }

    selectedHeader.appendChild(selectedInfo);
    const selectedOpenBtn = buildOpenCardButton(selected.card.title, selected.card.id);
    selectedOpenBtn.classList.add('map-list-open-btn');
    selectedHeader.appendChild(selectedOpenBtn);

    panel.appendChild(selectedHeader);

    if (blockers.length === 0 && dependents.length === 0) {
      panel.appendChild(
        buildStatePanel({
          icon: 'map',
          title: MAP_COPY.noCardLinksMessage,
          description: MAP_COPY.emptyBoardDescription,
          actionLabel: MAP_COPY.addButtonLabel,
          actionVariant: 'primary',
          onAction: () =>
            openAddDependencyDialog({ primaryCardId: selected.card.id }),
        })
      );
    } else {
      const blockerIds = new Set(blockers.map((b) => b.card.id));
      const cycleIds = new Set(
        dependents.filter((d) => blockerIds.has(d.card.id)).map((d) => d.card.id)
      );

      panel.appendChild(
        renderListSection({
          title: MAP_COPY.listView.blockedByHeading,
          items: blockers,
          emptyMessage: MAP_COPY.listView.emptyBlockedBy,
          role: 'blocker',
          cycleIds,
        })
      );

      panel.appendChild(
        renderListSection({
          title: MAP_COPY.listView.blocksHeading,
          items: dependents,
          emptyMessage: MAP_COPY.listView.emptyBlocks,
          role: 'dependent',
          cycleIds,
        })
      );
    }

    if (store.truncated) {
      const notice = document.createElement('p');
      notice.className = 'truncation-notice';
      notice.textContent = TRELLO_DATA_COPY.truncationNotice;
      panel.appendChild(notice);
    }

    bodySlotEl.appendChild(panel);
  }

  function renderBody() {
    if (!bodySlotEl) return;

    if (animTimer) {
      clearTimeout(animTimer);
      animTimer = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    canvasViewportEl = null;
    stageEl = null;
    floatingZoomControls = null;
    bodySlotEl.replaceChildren();

    if (store.status === 'loading' && !store.hasLoadedOnce) {
      bodySlotEl.appendChild(buildMapSkeletonCanvas());
      bodySlotEl.appendChild(buildLegendBar());
      return;
    }

    if (store.status === 'error') {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'alertTriangle',
          isError: true,
          title: MAP_COPY.errorTitle,
          description: store.errorMessage || MAP_COPY.errorFallback,
          actionLabel: MAP_COPY.retryLabel,
          onAction: () => {
            invalidateCache();
            store.hasLoadedOnce = false;
            store.optionsLoaded = false;
            loadMapData({ forceRefresh: true, reason: 'load' });
          },
        })
      );
      return;
    }

    if (store.status === 'emptyBoard' || !store.neighborhood?.selected) {
      bodySlotEl.appendChild(
        buildStatePanel({
          icon: 'map',
          title: MAP_COPY.emptyBoardTitle,
          description: MAP_COPY.emptyBoardDescription,
          actionLabel: MAP_COPY.addButtonLabel,
          actionVariant: 'primary',
          onAction: () => openAddDependencyDialog(),
        })
      );
      return;
    }

    if (store.viewMode === 'list') {
      renderListView();
    } else {
      renderMapView();
    }
  }

  async function loadMapData({
    cardId = store.selectedCardId,
    forceRefresh = false,
    reason = 'load',
  } = {}) {
    const reqId = store.requestId + 1;
    store.requestId = reqId;
    store.lastTransitionReason = reason;

    if (!store.hasLoadedOnce) {
      store.status = 'loading';
      store.isUpdating = false;
    } else {
      store.isUpdating = true;
    }
    store.errorMessage = '';
    syncToolbarControls();
    renderBody();
    announce(getAnnouncement());

    try {
      const optionsPromise = store.optionsLoaded
        ? Promise.resolve(null)
        : getDependencyFilterOptions({ forceRefresh, context: 'map' });

      let targetCardId = cardId;
      if (!targetCardId) {
        targetCardId = await getDefaultMapCardId({ forceRefresh });
        if (reqId !== store.requestId) return;
      }

      if (!targetCardId) {
        const optionsResult = await optionsPromise;
        if (reqId !== store.requestId) return;

        if (optionsResult && !optionsResult.error) {
          store.filterOptions = { lists: optionsResult.lists ?? [] };
          store.optionsLoaded = true;
        }
        store.selectedCardId = null;
        setMapSelectedCardId(null);
        store.neighborhood = null;
        store.hasLoadedOnce = true;
        store.loadedVersion = getDataVersion();
        store.loadedAtMs = getNowMs();
        store.isUpdating = false;
        store.status = 'emptyBoard';
        syncToolbarControls();
        renderBody();
        announce(getAnnouncement());
        return;
      }

      let [optionsResult, neighborhoodResult] = await Promise.all([
        optionsPromise,
        getCardNeighborhood(targetCardId, { forceRefresh }),
      ]);

      if (reqId !== store.requestId) return;

      if (optionsResult) {
        if (optionsResult.error) {
          store.isUpdating = false;
          store.status = 'error';
          store.errorMessage = optionsResult.error;
          syncToolbarControls();
          renderBody();
          announce(getAnnouncement());
          return;
        }
        store.filterOptions = { lists: optionsResult.lists ?? [] };
        store.optionsLoaded = true;
      }

      if (neighborhoodResult?.error) {
        store.isUpdating = false;
        store.status = 'error';
        store.errorMessage = neighborhoodResult.error;
        syncToolbarControls();
        renderBody();
        announce(getAnnouncement());
        return;
      }

      // If the previously selected card disappeared (e.g. archived), fall back to the default card.
      if (!neighborhoodResult?.selected) {
        const fallbackId = await getDefaultMapCardId({ forceRefresh: false });
        if (reqId !== store.requestId) return;

        if (!fallbackId) {
          store.selectedCardId = null;
          setMapSelectedCardId(null);
          store.neighborhood = null;
          store.hasLoadedOnce = true;
          store.loadedVersion = getDataVersion();
          store.loadedAtMs = getNowMs();
          store.isUpdating = false;
          store.status = 'emptyBoard';
          syncToolbarControls();
          renderBody();
          announce(getAnnouncement());
          return;
        }

        targetCardId = fallbackId;
        neighborhoodResult = await getCardNeighborhood(fallbackId, {
          forceRefresh: false,
        });
        if (reqId !== store.requestId) return;
        if (neighborhoodResult?.error) {
          store.isUpdating = false;
          store.status = 'error';
          store.errorMessage = neighborhoodResult.error;
          syncToolbarControls();
          renderBody();
          announce(getAnnouncement());
          return;
        }
      }

      if (!neighborhoodResult?.selected || neighborhoodResult.hasAnyLinks === false) {
        if (!cardId || neighborhoodResult.hasAnyLinks === false && !neighborhoodResult.selected) {
          store.selectedCardId = null;
          setMapSelectedCardId(null);
          store.neighborhood = null;
          store.status = 'emptyBoard';
        } else {
          store.selectedCardId = targetCardId;
          setMapSelectedCardId(targetCardId);
          store.neighborhood = neighborhoodResult;
          store.status = 'ready';
        }
      } else {
        store.selectedCardId = targetCardId;
        setMapSelectedCardId(targetCardId);
        store.neighborhood = neighborhoodResult;
        store.status = 'ready';
      }

      store.truncated = Boolean(neighborhoodResult?.truncated);
      store.hasLoadedOnce = true;
      store.loadedVersion = getDataVersion();
      store.loadedAtMs = getNowMs();
      store.isUpdating = false;
      pendingFitAfterRender = store.viewMode === 'map';
    } catch (err) {
      if (reqId !== store.requestId) return;
      store.isUpdating = false;
      store.status = 'error';
      store.errorMessage =
        err instanceof Error && err.message ? err.message : MAP_COPY.errorFallback;
    }

    syncToolbarControls();
    renderBody();
    announce(getAnnouncement());
  }

  function selectCardById(
    nextCardId,
    { pushHistory = true, reason = 'recenter' } = {}
  ) {
    if (!nextCardId) return;
    if (pushHistory && store.selectedCardId && store.selectedCardId !== nextCardId) {
      store.history.push(store.selectedCardId);
    }
    store.selectedCardId = nextCardId;
    store.expandedBlockers = false;
    store.expandedDependents = false;
    setMapSelectedCardId(nextCardId);
    loadMapData({ cardId: nextCardId, reason });
  }

  function mount(container) {
    if (!rootEl) {
      rootEl = document.createElement('div');
      rootEl.className = 'map-view';

      rootEl.appendChild(buildHeader());
      rootEl.appendChild(buildToolbar());

      bodySlotEl = document.createElement('div');
      bodySlotEl.className = 'map-body-slot';
      rootEl.appendChild(bodySlotEl);
    }

    container.appendChild(rootEl);

    const externalSelectedId = getAppState().mapSelectedCardId;
    const selectionChangedExternally =
      externalSelectedId && externalSelectedId !== store.selectedCardId;
    if (selectionChangedExternally) {
      store.selectedCardId = externalSelectedId;
      store.expandedBlockers = false;
      store.expandedDependents = false;
    }

    const cacheExpired =
      store.loadedAtMs > 0 && getNowMs() - store.loadedAtMs >= SNAPSHOT_CACHE_TTL_MS;

    if (
      !store.hasLoadedOnce ||
      selectionChangedExternally ||
      store.loadedVersion !== getDataVersion() ||
      cacheExpired
    ) {
      loadMapData({
        cardId: store.selectedCardId,
        reason: selectionChangedExternally ? 'recenter' : 'load',
      });
    } else {
      syncToolbarControls();
      if (store.viewMode === 'map') {
        pendingFitAfterRender = true;
      }
      renderBody();
      announce(getAnnouncement());
    }
  }

  subscribeDataVersion(() => {
    if (store.hasLoadedOnce && rootEl?.isConnected) {
      loadMapData({ cardId: store.selectedCardId, reason: 'load' });
    }
  });

  subscribeAppStore((nextAppState) => {
    if (
      nextAppState.activeView === 'dependency-map' &&
      rootEl?.isConnected &&
      nextAppState.mapSelectedCardId &&
      nextAppState.mapSelectedCardId !== store.selectedCardId
    ) {
      selectCardById(nextAppState.mapSelectedCardId, {
        pushHistory: false,
        reason: 'recenter',
      });
    }
  });

  return {
    mount,
    getAnnouncement,
  };
}
