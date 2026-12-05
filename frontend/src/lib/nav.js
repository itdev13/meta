import { useCallback, useState } from 'react';

// The app runs in an iframe whose URL the CRM resets on reload, so the open tab is kept in
// sessionStorage. Storage can be blocked for embedded pages — then this is plain state.
function read(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** useState for the current tab that survives a reload. `values` = the tabs that exist. */
export function useStoredTab(key, values, fallback) {
  const [tab, setTabState] = useState(() => {
    const saved = read(key);
    return values.includes(saved) ? saved : fallback;
  });
  const setTab = useCallback(
    (next) => {
      setTabState(next);
      try {
        window.sessionStorage.setItem(key, next);
      } catch {
        /* storage blocked */
      }
      // A new section starts at its top, not wherever the previous one was scrolled to.
      window.scrollTo({ top: 0 });
    },
    [key],
  );
  return [tab, setTab];
}
