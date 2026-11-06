import "server-only";
import { toResponse } from "./errors";

// Wraps a route handler so every thrown error becomes a JSON response.
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      return toResponse(e);
    }
  };
}

export async function json(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return {};
  }
}
