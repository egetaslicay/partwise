"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ChangeStatus } from "@/lib/types";
import { useAppSelector } from "@/store";

export function Actions({ id, status }: { id: string; status: ChangeStatus }) {
  const router = useRouter();
  const remembered = useAppSelector((s) => s.changeDraft.requestedBy);
  const [by, setBy] = useState(remembered || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === "applied" || status === "rejected") return null;

  const act = async (action: "submit" | "apply" | "reject") => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/change-requests/${id}/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ by }),
    });
    setBusy(false);
    if (!res.ok) {
      const body = await res.json();
      setError(body.issues?.[0]?.message ?? body.error);
      return;
    }
    router.refresh();
  };

  return (
    <div style={{ textAlign: "right" }}>
      <div className="toolbar" style={{ justifyContent: "flex-end", marginBottom: 0 }}>
        <input placeholder="your name" value={by} onChange={(e) => setBy(e.target.value)} style={{ width: 140 }} />
        {status === "draft" && (
          <button className="btn primary" disabled={busy} onClick={() => act("submit")}>
            Submit for review
          </button>
        )}
        {status === "submitted" && (
          <button className="btn primary" disabled={busy} onClick={() => act("apply")}>
            Approve and apply
          </button>
        )}
        <button className="btn danger" disabled={busy} onClick={() => act("reject")}>
          Reject
        </button>
      </div>
      {error && <div className="error">{error}</div>}
    </div>
  );
}
