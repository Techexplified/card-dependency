import * as stubSource from './stubSource.js';

// TODO: Implement src/data/trelloSource.js with the same { loadBoardDependencies, openCard }
// interface and switch here once Trello API/storage integration is ready.

export async function loadBoardDependencies() {
  return stubSource.loadBoardDependencies();
}

export function openCard(cardId) {
  return stubSource.openCard(cardId);
}
