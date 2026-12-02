let dataVersion = 0;
const listeners = new Set();

export function getDataVersion() {
  return dataVersion;
}

export function bumpDataVersion() {
  dataVersion += 1;
  for (const listener of listeners) {
    listener(dataVersion);
  }
  return dataVersion;
}

export function subscribeDataVersion(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
