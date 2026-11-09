"use client";

import Link from "next/link";
import { useAppDispatch, useAppSelector } from "@/store";
import { dismiss } from "@/store/live";
import { useEffect } from "react";

export function Nav() {
  const connected = useAppSelector((s) => s.live.connected);
  return (
    <nav className="nav">
      <div className="brand">
        <span className="brand-mark" /> Partwise
      </div>
      <Link href="/">Programs</Link>
      <Link href="/changes">Change requests</Link>
      <Link href="/import">CAD import</Link>
      <div className="live">
        <span className={connected ? "dot on" : "dot"} /> {connected ? "live" : "offline"}
      </div>
    </nav>
  );
}

// Pops a toast when any change request moves, from any user.
export function Toasts() {
  const events = useAppSelector((s) => s.live.events.slice(0, 3));
  const dispatch = useAppDispatch();
  useEffect(() => {
    const timers = events.map((e) => setTimeout(() => dispatch(dismiss(e.at)), 6000));
    return () => timers.forEach(clearTimeout);
  }, [events, dispatch]);
  return (
    <div className="toast-stack">
      {events.map((e) => (
        <Link key={e.at} href={`/changes/${e.id}`} className="toast">
          <span className="mono">{e.number}</span> is now <span className={`badge ${e.status}`}>{e.status}</span>
          <div className="muted">{e.title}</div>
        </Link>
      ))}
    </div>
  );
}
