import { TONE_COLORS } from '../config/overview.js';
import { createIconSpan } from './icons.js';

/**
 * Applies CSS custom properties for a tone key (and optional label tone) from TONE_COLORS.
 */
export function applyToneVars(element, toneKey, labelToneKey) {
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

/**
 * Renders the stat tiles grid shared by Overview and Blocked Cards.
 */
export function buildStatTilesGrid({
  tiles,
  counts,
  ariaLabel = 'Dependency metrics',
  columns = 2,
  useLabelTone = true,
}) {
  const statsGrid = document.createElement('section');
  statsGrid.className = columns === 3 ? 'stats-grid stats-grid-3' : 'stats-grid';
  statsGrid.setAttribute('aria-label', ariaLabel);

  for (const tileDef of tiles) {
    const tile = document.createElement('article');
    tile.className = columns === 3 ? 'stat-tile stat-tile-compact' : 'stat-tile';
    applyToneVars(tile, tileDef.tone, useLabelTone ? tileDef.labelTone : null);

    tile.appendChild(createIconSpan(tileDef.icon, 'stat-icon-tile'));

    const content = document.createElement('div');
    content.className = 'stat-content';

    const valueEl = document.createElement('div');
    valueEl.className = 'stat-value';
    valueEl.textContent = String(counts[tileDef.id] ?? 0);

    const labelEl = document.createElement('div');
    labelEl.className =
      useLabelTone && tileDef.labelTone === 'danger'
        ? 'stat-label stat-label-danger'
        : 'stat-label';
    labelEl.textContent = tileDef.label;

    content.appendChild(valueEl);
    content.appendChild(labelEl);
    tile.appendChild(content);
    statsGrid.appendChild(tile);
  }

  return statsGrid;
}
