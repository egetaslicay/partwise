import "server-only";
import { Client } from "pg";

type Listener = (payload: string) => void;

// One LISTEN connection per server process, fanned out to every open
// browser tab. Reconnects with backoff if Postgres restarts.
const g = globalThis as unknown as { partwiseBus?: Bus };

class Bus {
  private listeners = new Set<Listener>();
  private client: Client | null = null;
  private connecting: Promise<void> | null = null;
  private retry = 500;

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    void this.ensure();
    return () => this.listeners.delete(fn);
  }

  private ensure(): Promise<void> {
    if (this.client || this.connecting) return this.connecting ?? Promise.resolve();
    this.connecting = (async () => {
      const c = new Client({ connectionString: process.env.DATABASE_URL });
      c.on("notification", (m) => {
        for (const fn of this.listeners) fn(m.payload ?? "{}");
      });
      c.on("error", () => this.reset());
      c.on("end", () => this.reset());
      try {
        await c.connect();
        await c.query("LISTEN partwise_events");
        this.client = c;
        this.retry = 500;
      } catch {
        await c.end().catch(() => {});
        setTimeout(() => void this.ensure(), (this.retry = Math.min(this.retry * 2, 15000)));
      } finally {
        this.connecting = null;
      }
    })();
    return this.connecting;
  }

  private reset() {
    this.client = null;
    if (this.listeners.size) setTimeout(() => void this.ensure(), this.retry);
  }
}

export const bus = (g.partwiseBus ??= new Bus());
