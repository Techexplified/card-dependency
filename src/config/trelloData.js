export const SNAPSHOT_CACHE_TTL_MS = 30 * 1000;
export const CARD_TRUNCATION_THRESHOLD = 1000;

export const DONE_LIST_NAMES = ['Done', 'Completed', 'Complete', 'Closed', 'Shipped'];
export const NOT_STARTED_LIST_NAMES = ['To Do', 'Backlog', 'Planned', 'Not Started', 'Ideas'];

export const LINK_STORAGE_CONFIG = {
  scope: 'board',
  visibility: 'shared',
  key: 'deps.links',
  maxSerializedChars: 7500,
};

export const TRELLO_DATA_COPY = {
  truncationNotice: 'This board has more than 1,000 cards. Results may be incomplete.',
  storageFullError: 'Link storage is full. Remove some dependencies first.',
  notInitializedError: 'Trello client is not initialized.',
  snapshotLoadError: 'Could not load board data from Trello.',
  linkReadError: 'Could not load dependency links from board storage.',
  linkWriteError: 'Could not save dependency link to board storage.',
};

let nowProvider = () => Date.now();

export function getNowMs() {
  return nowProvider();
}

export function getNowIso() {
  return new Date(nowProvider()).toISOString();
}

export function setNowProvider(fn) {
  nowProvider = typeof fn === 'function' ? fn : () => Date.now();
}
