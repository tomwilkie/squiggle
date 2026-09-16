import { useSyncExternalStore } from 'react';

/** The URL fragment, as an external source like any other. */
function subscribe(listener: () => void): () => void {
  window.addEventListener('hashchange', listener);
  return () => {
    window.removeEventListener('hashchange', listener);
  };
}

const read = (): string => window.location.hash.replace(/^#/, '');

export function useHash(): string {
  return useSyncExternalStore(subscribe, read, () => '');
}
