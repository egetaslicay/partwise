import { createSlice, type PayloadAction } from "@reduxjs/toolkit";

export type LiveEvent = { type: "change_request"; id: string; number: string; status: string; program_id: string; title: string; at: number };

const MAX = 20;

export const live = createSlice({
  name: "live",
  initialState: { connected: false, events: [] as LiveEvent[] },
  reducers: {
    connected(s, a: PayloadAction<boolean>) {
      s.connected = a.payload;
    },
    received(s, a: PayloadAction<LiveEvent>) {
      s.events.unshift(a.payload);
      if (s.events.length > MAX) s.events.length = MAX;
    },
    dismiss(s, a: PayloadAction<number>) {
      s.events = s.events.filter((e) => e.at !== a.payload);
    },
  },
});

export const { connected, received, dismiss } = live.actions;
