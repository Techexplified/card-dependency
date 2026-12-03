import { createIconSpan } from './icons.js';

/**
 * Builds an empty, filteredEmpty, error, or placeholder state panel.
 */
export function buildStatePanel({
  icon,
  isError = false,
  title,
  description,
  actionLabel,
  actionVariant = 'secondary',
  onAction,
}) {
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
    btn.className = actionVariant === 'primary' ? 'primary-action-btn' : 'retry-btn';
    btn.textContent = actionLabel;
    btn.addEventListener('click', onAction);
    panel.appendChild(btn);
  }

  return panel;
}

/**
 * Builds a debounced search input control with search icon.
 */
export function buildSearchInput({
  value = '',
  placeholder = 'Search cards...',
  ariaLabel = 'Search cards',
  debounceMs = 250,
  onSearch,
}) {
  let debounceTimer = null;

  const searchWrap = document.createElement('div');
  searchWrap.className = 'search-input-wrap';
  searchWrap.appendChild(createIconSpan('search', 'search-icon'));

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'search-input';
  input.placeholder = placeholder;
  input.setAttribute('aria-label', ariaLabel);
  input.value = value;

  input.addEventListener('input', () => {
    const nextValue = input.value;
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      onSearch(nextValue);
    }, debounceMs);
  });

  searchWrap.appendChild(input);

  return { element: searchWrap, inputEl: input };
}

/**
 * Builds a styled native <select> filter wrapper with custom chevron.
 */
export function buildFilterSelect({ label, onChange }) {
  const control = document.createElement('div');
  control.className = 'filter-control';

  const select = document.createElement('select');
  select.className = 'filter-select';
  select.setAttribute('aria-label', label);

  select.addEventListener('change', () => {
    onChange(select.value);
  });

  control.appendChild(select);
  control.appendChild(createIconSpan('chevronDown', 'filter-chevron'));

  return { element: control, selectEl: select };
}

/**
 * Populates a native filter <select> with "<Label>: All" and "<Label>: <Option>" entries.
 */
export function syncFilterSelectOptions(
  selectEl,
  { label, allLabel = 'All', options = [], currentValue = 'all' }
) {
  selectEl.replaceChildren();

  const allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = `${label}: ${allLabel}`;
  selectEl.appendChild(allOption);

  for (const opt of options) {
    const optionEl = document.createElement('option');
    optionEl.value = String(opt.id);
    optionEl.textContent = `${label}: ${opt.name ?? opt.label}`;
    selectEl.appendChild(optionEl);
  }

  const target = String(currentValue ?? 'all');
  const validOption = Array.from(selectEl.options).some((opt) => opt.value === target);
  selectEl.value = validOption ? target : 'all';
}
