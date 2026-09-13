import { useCallback, useState } from 'react';
import type { Definition } from '../model/definitions';

type Lookup = (word: string) => Definition | null;

/* Kept outside the hook: the module is worth loading once per session. */
let lookup: Lookup | undefined;
let loading: Promise<Lookup> | undefined;

async function loadLookup(): Promise<Lookup> {
  loading ??= import('../model/definitions').then((module) => {
    lookup = module.define;
    return module.define;
  });
  return loading;
}

export interface Entry {
  readonly word: string;
  /** null once looked up and not found; undefined while still loading. */
  readonly definition: Definition | null | undefined;
}

export interface DefinitionController {
  readonly entry: Entry | null;
  show: (word: string) => void;
  dismiss: () => void;
}

/**
 * Definitions are a few megabytes, and most sessions never ask for one, so the
 * data is fetched on the first lookup and kept from then on.
 */
export function useDefinition(): DefinitionController {
  const [entry, setEntry] = useState<Entry | null>(null);

  const show = useCallback((word: string) => {
    if (lookup) {
      setEntry({ word, definition: lookup(word) });
      return;
    }
    setEntry({ word, definition: undefined });
    void loadLookup().then((ready) => {
      setEntry((current) => (current?.word === word ? { word, definition: ready(word) } : current));
    });
  }, []);

  const dismiss = useCallback(() => {
    setEntry(null);
  }, []);

  return { entry, show, dismiss };
}
