import { useEffect, useState } from 'react';

/**
 * Persists state in window.localStorage with safe JSON parsing and fallback.
 */
export function useLocalStorage<T>(
  storageKey: string,
  initialValue: T,
  validator?: (parsed: unknown) => parsed is T
): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    if (typeof window === 'undefined') {
      return initialValue;
    }

    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw === null) {
        return initialValue;
      }
      const parsed: unknown = JSON.parse(raw);
      if (validator && !validator(parsed)) {
        return initialValue;
      }
      return parsed as T;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Ignore storage quota / private-mode write errors
    }
  }, [storageKey, state]);

  return [state, setState];
}
