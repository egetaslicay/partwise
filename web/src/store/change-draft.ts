import { createAsyncThunk, createSlice, nanoid, type PayloadAction } from "@reduxjs/toolkit";
import type { ChangeField, ImpactRow } from "@/lib/types";
import type { ChangeItemInput } from "@/lib/validation";

export type DraftItem = {
  key: string;
  field: ChangeField;
  targetId: string; // part id, or BOM line id for quantity edits
  label: string;
  current: number | null;
  newValue: number | null;
};

export type ChangeDraftState = {
  programId: string | null;
  title: string;
  reason: string;
  requestedBy: string;
  items: DraftItem[];
  preview: { status: "idle" | "loading" | "ready" | "error"; rows: ImpactRow[]; error: string | null; requestId: string | null };
  submit: { status: "idle" | "saving" | "error"; error: string | null };
};

const initialState: ChangeDraftState = {
  programId: null,
  title: "",
  reason: "",
  requestedBy: "",
  items: [],
  preview: { status: "idle", rows: [], error: null, requestId: null },
  submit: { status: "idle", error: null },
};

export function toInput(i: DraftItem): ChangeItemInput | null {
  if (i.newValue == null || Number.isNaN(i.newValue)) return null;
  return i.field === "quantity"
    ? { field: "quantity", bomLineId: i.targetId, newValue: i.newValue }
    : { field: i.field, partId: i.targetId, newValue: i.newValue };
}

// Only items that actually change something are sent.
export const readyItems = (s: Pick<ChangeDraftState, "items">) =>
  s.items.filter((i) => i.newValue != null && i.newValue !== i.current).map(toInput).filter((x): x is ChangeItemInput => x !== null);

export const fetchPreview = createAsyncThunk<ImpactRow[], void, { state: { changeDraft: ChangeDraftState } }>(
  "changeDraft/preview",
  async (_, { getState, signal, rejectWithValue }) => {
    const s = getState().changeDraft;
    const res = await fetch("/api/impact-preview", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ programId: s.programId, items: readyItems(s) }),
      signal,
    });
    const body = await res.json();
    if (!res.ok) return rejectWithValue(body.error ?? "preview failed") as never;
    return body as ImpactRow[];
  },
  { condition: (_, { getState }) => readyItems(getState().changeDraft).length > 0 && getState().changeDraft.programId !== null },
);

export const changeDraft = createSlice({
  name: "changeDraft",
  initialState,
  reducers: {
    start(s, a: PayloadAction<{ programId: string }>) {
      if (s.programId !== a.payload.programId) Object.assign(s, initialState, { programId: a.payload.programId, requestedBy: s.requestedBy });
    },
    setMeta(s, a: PayloadAction<Partial<Pick<ChangeDraftState, "title" | "reason" | "requestedBy">>>) {
      Object.assign(s, a.payload);
    },
    addItem(s, a: PayloadAction<Omit<DraftItem, "key" | "newValue"> & { newValue?: number | null }>) {
      const dup = s.items.find((i) => i.field === a.payload.field && i.targetId === a.payload.targetId);
      if (dup) return;
      s.items.push({ key: nanoid(), newValue: a.payload.newValue ?? null, ...a.payload });
    },
    setValue(s, a: PayloadAction<{ key: string; value: number | null }>) {
      const it = s.items.find((i) => i.key === a.payload.key);
      if (it) it.newValue = a.payload.value;
    },
    removeItem(s, a: PayloadAction<string>) {
      s.items = s.items.filter((i) => i.key !== a.payload);
      if (readyItems(s).length === 0) s.preview = initialState.preview;
    },
    saving(s) {
      s.submit = { status: "saving", error: null };
    },
    saveFailed(s, a: PayloadAction<string>) {
      s.submit = { status: "error", error: a.payload };
    },
    reset(s) {
      Object.assign(s, initialState, { requestedBy: s.requestedBy });
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchPreview.pending, (s, a) => {
      s.preview.status = "loading";
      s.preview.requestId = a.meta.requestId;
    })
      .addCase(fetchPreview.fulfilled, (s, a) => {
        // ignore answers to older edits that arrive late
        if (s.preview.requestId !== a.meta.requestId) return;
        s.preview = { status: "ready", rows: a.payload, error: null, requestId: null };
      })
      .addCase(fetchPreview.rejected, (s, a) => {
        if (s.preview.requestId !== a.meta.requestId || a.meta.aborted) return;
        s.preview = { status: "error", rows: [], error: (a.payload as string) ?? a.error.message ?? "preview failed", requestId: null };
      });
  },
});

export const { start, setMeta, addItem, setValue, removeItem, saving, saveFailed, reset } = changeDraft.actions;

export const totals = (rows: ImpactRow[]) =>
  rows.reduce((t, r) => ({ mass: t.mass + r.massDelta, cost: t.cost + r.costDelta }), { mass: 0, cost: 0 });
