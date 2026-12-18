"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import {
  readEntityListState,
  serializeEntityListPreferences,
  serializeEntityListState,
  type EntityListConfig,
  type EntityListState,
} from "./entity-list-state";

export function useEntityListState(
  storageKey: string,
  config: EntityListConfig,
) {
  const pathname = usePathname();
  const [state, setState] = useState<EntityListState>(() =>
    readEntityListState("", null, config),
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const read = () => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(storageKey);
      } catch {
        // Local preferences are optional.
      }
      setState(readEntityListState(location.search, saved, config));
      setReady(true);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [storageKey, config]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(storageKey, serializeEntityListPreferences(state));
    } catch {
      // Local preferences are optional.
    }
    const query = serializeEntityListState(state, location.search, config);
    const target = `${pathname}${query ? `?${query}` : ""}`;
    const current = `${location.pathname}${location.search}`;
    if (target !== current)
      window.history.replaceState(window.history.state, "", target);
  }, [config, pathname, ready, state, storageKey]);

  return [state, setState, ready] as const;
}
