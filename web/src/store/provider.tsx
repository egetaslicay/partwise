"use client";

import { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { connected, received, type LiveEvent } from "./live";
import { makeStore } from "./index";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(makeStore);

  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onopen = () => store.dispatch(connected(true));
    es.onerror = () => store.dispatch(connected(false));
    es.addEventListener("change", (e) => {
      const data = JSON.parse((e as MessageEvent).data) as Omit<LiveEvent, "at">;
      store.dispatch(received({ ...data, at: Date.now() }));
    });
    return () => es.close();
  }, [store]);

  return <Provider store={store}>{children}</Provider>;
}
