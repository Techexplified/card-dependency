export const ADD_DEPENDENCY_LIMITS = {
  searchLimit: 50,
  searchDebounceMs: 200,
};

export const RELATION_TYPES = [
  { id: 'depends_on', label: 'Depends on' },
  { id: 'blocks', label: 'Blocks' },
];

export const RELATION_SENTENCE_TEMPLATES = {
  depends_on: '{primary} depends on {related}',
  blocks: '{primary} blocks {related}',
};

export const ADD_DEPENDENCY_ERRORS = {
  primaryRequired: 'Select a primary card',
  relatedRequired: 'Select a related card',
  same_card: "A card can't depend on itself.",
  duplicate: 'These cards are already linked.',
  cycle: 'This would create a circular dependency.',
  validateFailed: "Couldn't validate the dependency. Try again.",
  createFailed: "Couldn't add the dependency. Try again.",
  searchFailed: "Couldn't load cards.",
};

export const ADD_DEPENDENCY_COPY = {
  stepTitles: {
    1: 'Add Dependency',
    2: 'Review Dependency',
    3: 'Dependency Added',
  },
  closeDialogLabel: 'Close dialog',
  primaryFieldLabel: 'Select the primary card',
  primaryPlaceholder: 'Search for a card...',
  relationFieldLabel: 'Relationship type',
  relatedFieldLabel: 'Select the related card',
  relatedPlaceholder: 'Search for a card...',
  requiredSymbol: '*',
  cancelLabel: 'Cancel',
  nextLabel: 'Next',
  validatingLabel: 'Checking...',
  backLabel: 'Back',
  submitLabel: 'Add Dependency',
  submittingLabel: 'Adding...',
  addAnotherLabel: 'Add Another',
  doneLabel: 'Done',
  reviewIntro: 'This will add:',
  successTitle: 'Dependency Added',
  successDescription: 'The relationship has been created successfully.',
  loadingCardsText: 'Loading cards...',
  noCardsText: 'No cards found',
  truncatedCardsText: 'Keep typing to narrow results',
  retryLabel: 'Retry',
  toggleListLabel: 'Toggle card options',
  stepAnnouncements: {
    1: 'Step 1: Add Dependency',
    2: 'Step 2: Review Dependency',
    3: 'Dependency Added. The relationship has been created successfully.',
  },
};
