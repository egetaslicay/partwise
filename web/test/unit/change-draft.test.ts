import { configureStore } from "@reduxjs/toolkit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addItem, changeDraft, fetchPreview, readyItems, removeItem, setValue, start, totals } from "@/store/change-draft";

const store = () => configureStore({ reducer: { changeDraft: changeDraft.reducer } });
const P = "11111111-1111-4111-8111-111111111111";
const L = "22222222-2222-4222-8222-222222222222";

afterEach(() => vi.unstubAllGlobals());

describe("change draft", () => {
  it("ignores duplicate targets and unchanged values", () => {
    const s = store();
    s.dispatch(start({ programId: P }));
    s.dispatch(addItem({ field: "mass_kg", targetId: P, label: "P1", current: 1.5 }));
    s.dispatch(addItem({ field: "mass_kg", targetId: P, label: "P1", current: 1.5 }));
    s.dispatch(addItem({ field: "quantity", targetId: L, label: "A → P1", current: 4 }));
    const [a, b] = s.getState().changeDraft.items;
    expect(s.getState().changeDraft.items).toHaveLength(2);
    s.dispatch(setValue({ key: a.key, value: 1.5 }));
    s.dispatch(setValue({ key: b.key, value: 3 }));
    expect(readyItems(s.getState().changeDraft)).toEqual([{ field: "quantity", bomLineId: L, newValue: 3 }]);
  });

  it("switching program clears the draft but keeps the author", () => {
    const s = store();
    s.dispatch(start({ programId: P }));
    s.dispatch(changeDraft.actions.setMeta({ requestedBy: "j.ramirez", title: "x" }));
    s.dispatch(addItem({ field: "mass_kg", targetId: P, label: "P1", current: 1 }));
    s.dispatch(start({ programId: L }));
    expect(s.getState().changeDraft).toMatchObject({ programId: L, title: "", requestedBy: "j.ramirez", items: [] });
  });

  it("does not call the API with nothing to preview", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const s = store();
    s.dispatch(start({ programId: P }));
    await s.dispatch(fetchPreview());
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stores preview rows and drops them when the last item goes", async () => {
    const rows = [{ assemblyId: "x", partNumber: "T-0", name: "Top", massBefore: 10, massDelta: -2, massAfter: 8, costBefore: 5, costDelta: 1, costAfter: 6 }];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(rows), { status: 200 })));
    const s = store();
    s.dispatch(start({ programId: P }));
    s.dispatch(addItem({ field: "mass_kg", targetId: P, label: "P1", current: 1, newValue: 0.5 }));
    await s.dispatch(fetchPreview());
    expect(s.getState().changeDraft.preview).toMatchObject({ status: "ready", rows });
    expect(totals(s.getState().changeDraft.preview.rows)).toEqual({ mass: -2, cost: 1 });
    s.dispatch(removeItem(s.getState().changeDraft.items[0].key));
    expect(s.getState().changeDraft.preview.status).toBe("idle");
  });

  it("keeps the server's error message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "part not found" }), { status: 422 })));
    const s = store();
    s.dispatch(start({ programId: P }));
    s.dispatch(addItem({ field: "mass_kg", targetId: P, label: "P1", current: 1, newValue: 2 }));
    await s.dispatch(fetchPreview());
    expect(s.getState().changeDraft.preview).toMatchObject({ status: "error", error: "part not found" });
  });
});
