import {
  ADD_DEPENDENCY_COPY,
  ADD_DEPENDENCY_ERRORS,
  ADD_DEPENDENCY_LIMITS,
} from '../config/addDependency.js';
import { createIconSpan } from './icons.js';

/**
 * Accessible searchable card combobox (ARIA combobox + listbox).
 * Renders all card titles and list names via textContent only.
 */
export function createCardCombobox({
  id,
  labelId = null,
  ariaLabel = null,
  ariaRequired = true,
  clearOnInput = true,
  wrapperClassName = '',
  placeholder = '',
  selectedCard = null,
  excludeId = null,
  errorId = null,
  searchFn,
  onSelect,
  onInputChange = null,
}) {
  const listboxId = `${id}-listbox`;
  const limit = ADD_DEPENDENCY_LIMITS.searchLimit;
  const debounceMs = ADD_DEPENDENCY_LIMITS.searchDebounceMs;

  let currentExcludeId = excludeId;
  let currentSelected = selectedCard;
  let isOpen = false;
  let isLoading = false;
  let loadError = '';
  let items = [];
  let truncated = false;
  let activeIndex = -1;
  let requestId = 0;
  let debounceTimer = null;
  let isDestroyed = false;

  const wrapper = document.createElement('div');
  wrapper.className = wrapperClassName ? `combobox ${wrapperClassName}` : 'combobox';

  const control = document.createElement('div');
  control.className = 'combobox-control';

  control.appendChild(createIconSpan('card', 'combobox-leading-icon'));

  const input = document.createElement('input');
  input.id = id;
  input.type = 'text';
  input.className = 'combobox-input';
  input.placeholder = placeholder;
  input.autocomplete = 'off';
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', listboxId);
  if (labelId) {
    input.setAttribute('aria-labelledby', labelId);
  } else if (ariaLabel) {
    input.setAttribute('aria-label', ariaLabel);
  }
  if (ariaRequired) {
    input.setAttribute('aria-required', 'true');
  }
  input.setAttribute('aria-invalid', 'false');
  if (currentSelected) {
    input.value = currentSelected.title;
  }

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'combobox-toggle-btn';
  toggleBtn.tabIndex = -1;
  toggleBtn.setAttribute('aria-label', ADD_DEPENDENCY_COPY.toggleListLabel);
  toggleBtn.appendChild(createIconSpan('chevronDown', 'combobox-chevron-icon'));

  control.appendChild(input);
  control.appendChild(toggleBtn);
  wrapper.appendChild(control);

  const listbox = document.createElement('div');
  listbox.id = listboxId;
  listbox.className = 'combobox-listbox';
  listbox.setAttribute('role', 'listbox');
  if (labelId) {
    listbox.setAttribute('aria-labelledby', labelId);
  } else if (ariaLabel) {
    listbox.setAttribute('aria-label', ariaLabel);
  }
  listbox.hidden = true;
  wrapper.appendChild(listbox);

  function updateActiveDescendant() {
    if (isOpen && activeIndex >= 0 && items[activeIndex]) {
      input.setAttribute('aria-activedescendant', `${id}-opt-${activeIndex}`);
    } else {
      input.removeAttribute('aria-activedescendant');
    }

    const optionEls = listbox.querySelectorAll('[role="option"]');
    optionEls.forEach((optEl, idx) => {
      if (idx === activeIndex) {
        optEl.classList.add('is-active');
        optEl.scrollIntoView?.({ block: 'nearest' });
      } else {
        optEl.classList.remove('is-active');
      }
    });
  }

  function renderListbox() {
    listbox.replaceChildren();

    if (isLoading) {
      const statusRow = document.createElement('div');
      statusRow.className = 'combobox-status-row';
      statusRow.textContent = ADD_DEPENDENCY_COPY.loadingCardsText;
      listbox.appendChild(statusRow);
      updateActiveDescendant();
      return;
    }

    if (loadError) {
      const errorRow = document.createElement('div');
      errorRow.className = 'combobox-error-row';

      const msg = document.createElement('span');
      msg.className = 'combobox-error-text';
      msg.textContent = loadError;

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'combobox-retry-btn';
      retryBtn.textContent = ADD_DEPENDENCY_COPY.retryLabel;
      retryBtn.addEventListener('mousedown', (event) => {
        event.preventDefault();
      });
      retryBtn.addEventListener('click', () => {
        runSearch(input.value);
      });

      errorRow.appendChild(msg);
      errorRow.appendChild(retryBtn);
      listbox.appendChild(errorRow);
      updateActiveDescendant();
      return;
    }

    if (items.length === 0) {
      const emptyRow = document.createElement('div');
      emptyRow.className = 'combobox-status-row';
      emptyRow.textContent = ADD_DEPENDENCY_COPY.noCardsText;
      listbox.appendChild(emptyRow);
      updateActiveDescendant();
      return;
    }

    items.forEach((card, index) => {
      const option = document.createElement('div');
      option.id = `${id}-opt-${index}`;
      option.className = 'combobox-option';
      option.setAttribute('role', 'option');
      const isSelected = currentSelected?.id === card.id;
      option.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      if (isSelected) {
        option.classList.add('is-selected');
      }

      const titleEl = document.createElement('div');
      titleEl.className = 'combobox-option-title';
      titleEl.textContent = card.title;

      const listEl = document.createElement('div');
      listEl.className = 'combobox-option-list';
      listEl.textContent = card.listName;

      option.appendChild(titleEl);
      option.appendChild(listEl);

      option.addEventListener('mousedown', (event) => {
        event.preventDefault();
      });
      option.addEventListener('click', () => {
        selectCard(card);
      });

      listbox.appendChild(option);
    });

    if (truncated) {
      const note = document.createElement('div');
      note.className = 'combobox-truncated-row';
      note.textContent = ADD_DEPENDENCY_COPY.truncatedCardsText;
      listbox.appendChild(note);
    }

    updateActiveDescendant();
  }

  async function runSearch(query) {
    if (isDestroyed) return;
    const reqId = requestId + 1;
    requestId = reqId;
    isLoading = true;
    loadError = '';
    activeIndex = -1;
    renderListbox();

    try {
      const result = await searchFn({
        query,
        limit: limit + 1,
        excludeId: currentExcludeId,
      });

      if (isDestroyed || reqId !== requestId) return;

      isLoading = false;
      if (!Array.isArray(result)) {
        items = [];
        truncated = false;
        loadError = result?.error || ADD_DEPENDENCY_ERRORS.searchFailed;
      } else {
        truncated = result.length > limit;
        items = result.slice(0, limit);
        loadError = '';
        if (items.length > 0) {
          const selectedIdx = currentSelected
            ? items.findIndex((item) => item.id === currentSelected.id)
            : -1;
          activeIndex = selectedIdx >= 0 ? selectedIdx : 0;
        }
      }
    } catch {
      if (isDestroyed || reqId !== requestId) return;
      isLoading = false;
      items = [];
      truncated = false;
      loadError = ADD_DEPENDENCY_ERRORS.searchFailed;
    }

    renderListbox();
  }

  function openList({ searchQuery } = {}) {
    if (!isOpen) {
      isOpen = true;
      listbox.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      control.classList.add('is-open');
    }
    const queryToRun = searchQuery !== undefined ? searchQuery : '';
    runSearch(queryToRun);
  }

  function closeList({ restoreSelectedText = true } = {}) {
    if (!isOpen) return;
    isOpen = false;
    listbox.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    control.classList.remove('is-open');
    activeIndex = -1;
    updateActiveDescendant();
    if (restoreSelectedText) {
      input.value = currentSelected ? currentSelected.title : '';
    }
  }

  function selectCard(card) {
    currentSelected = card;
    input.value = card ? card.title : '';
    closeList({ restoreSelectedText: false });
    if (onSelect) {
      onSelect(card);
    }
  }

  input.addEventListener('click', () => {
    if (!isOpen) {
      // Open with unfiltered list when input is empty or shows the already selected card
      const query = currentSelected && input.value === currentSelected.title ? '' : input.value;
      openList({ searchQuery: query });
    }
  });

  input.addEventListener('input', () => {
    if (clearOnInput && currentSelected && input.value !== currentSelected.title) {
      currentSelected = null;
      if (onSelect) {
        onSelect(null);
      }
    }
    if (onInputChange) {
      onInputChange();
    }
    if (!isOpen) {
      isOpen = true;
      listbox.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      control.classList.add('is-open');
    }

    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    const nextQuery = input.value;
    debounceTimer = setTimeout(() => {
      runSearch(nextQuery);
    }, debounceMs);
  });

  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen) {
        const query = currentSelected && input.value === currentSelected.title ? '' : input.value;
        openList({ searchQuery: query });
        return;
      }
      if (items.length > 0) {
        activeIndex = (activeIndex + 1) % items.length;
        updateActiveDescendant();
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!isOpen) {
        const query = currentSelected && input.value === currentSelected.title ? '' : input.value;
        openList({ searchQuery: query });
        return;
      }
      if (items.length > 0) {
        activeIndex = activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
        updateActiveDescendant();
      }
      return;
    }

    if (event.key === 'Enter') {
      if (isOpen && activeIndex >= 0 && items[activeIndex]) {
        event.preventDefault();
        selectCard(items[activeIndex]);
      }
      return;
    }

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        event.stopPropagation();
        closeList({ restoreSelectedText: true });
      }
    }
  });

  input.addEventListener('blur', () => {
    closeList({ restoreSelectedText: true });
  });

  toggleBtn.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });

  toggleBtn.addEventListener('click', () => {
    if (isOpen) {
      closeList({ restoreSelectedText: true });
    } else {
      input.focus();
      const query = currentSelected && input.value === currentSelected.title ? '' : input.value;
      openList({ searchQuery: query });
    }
  });

  return {
    element: wrapper,
    inputEl: input,
    setExcludeId(nextExcludeId) {
      currentExcludeId = nextExcludeId;
      if (isOpen) {
        runSearch(
          currentSelected && input.value === currentSelected.title ? '' : input.value
        );
      }
    },
    setError(errorMessage) {
      const hasError = Boolean(errorMessage);
      input.setAttribute('aria-invalid', hasError ? 'true' : 'false');
      if (hasError && errorId) {
        input.setAttribute('aria-describedby', errorId);
        control.classList.add('has-error');
      } else {
        input.removeAttribute('aria-describedby');
        control.classList.remove('has-error');
      }
    },
    setSelectedCard(card) {
      currentSelected = card;
      input.value = card ? card.title : '';
    },
    destroy() {
      isDestroyed = true;
      requestId += 1;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
    },
  };
}
