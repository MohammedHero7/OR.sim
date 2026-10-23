// "Your prepared drugs" — a per-user shortlist of medications the trainee
// has drawn up ahead of time so they're one tap away intraoperatively.
// Stored in localStorage, keyed by user id so accounts on a shared machine
// keep separate lists.
import { useCallback, useEffect, useState } from 'react';

const KEY_PREFIX = 'orsim_prepared_drugs:';

function storageKey(userId: string | null | undefined): string {
  return KEY_PREFIX + (userId || 'anonymous');
}

function load(key: string): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function save(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Storage full or blocked — the list just won't persist this session.
  }
}

export function usePreparedDrugs(userId: string | null | undefined) {
  const key = storageKey(userId);
  const [ids, setIds] = useState<string[]>(() => load(key));

  // Reload when the signed-in user changes.
  useEffect(() => {
    setIds(load(key));
  }, [key]);

  const update = useCallback(
    (fn: (prev: string[]) => string[]) => {
      setIds((prev) => {
        const next = fn(prev);
        save(key, next);
        return next;
      });
    },
    [key]
  );

  const add = useCallback((id: string) => update((prev) => (prev.includes(id) ? prev : [...prev, id])), [update]);
  const remove = useCallback((id: string) => update((prev) => prev.filter((x) => x !== id)), [update]);
  const toggle = useCallback(
    (id: string) => update((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    [update]
  );
  const clear = useCallback(() => update(() => []), [update]);

  return { ids, add, remove, toggle, clear };
}
