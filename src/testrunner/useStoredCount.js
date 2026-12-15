import { useEffect, useState } from "react";
import { STORED_EVENT } from "./store";

/**
 * How many items a stored list holds, kept current: re-read when this tab
 * writes the key (writeJson and dbSync announce it) or another tab does (the
 * browser's own storage event). For counts shown outside the view that owns
 * the list, such as the sidebar's badges.
 *
 * @param {string} key the localStorage key the list lives under.
 * @param {() => any[]} load reads the list; must be a stable function.
 * @returns {number}
 */
export function useStoredCount(key, load) {
  const [count, setCount] = useState(() => load().length);
  useEffect(() => {
    const reload = (e) => {
      const changed = e.type === "storage" ? e.key : e.detail && e.detail.key;
      // A null key from the storage event means the whole store was cleared.
      if (changed == null || changed === key) setCount(load().length);
    };
    window.addEventListener(STORED_EVENT, reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener(STORED_EVENT, reload);
      window.removeEventListener("storage", reload);
    };
  }, [key, load]);
  return count;
}
