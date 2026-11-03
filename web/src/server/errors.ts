import { ZodError } from "zod";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`);

// Turns thrown errors into JSON responses. Database rules (cycle guard,
// stale change, check constraints) are surfaced to the user as 409/422.
export function toResponse(e: unknown): Response {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError) {
    return Response.json({ error: "invalid request", issues: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 400 });
  }
  const pg = e as { code?: string; message?: string; constraint?: string };
  switch (pg.code) {
    case "23514": // check_violation: includes the BOM cycle guard
    case "23505": // unique_violation
      return Response.json({ error: pg.message, constraint: pg.constraint }, { status: 409 });
    case "40001": // serialization_failure: stale change request
      return Response.json({ error: pg.message }, { status: 409 });
    case "22P02": // invalid_text_representation, e.g. a bad uuid
      return Response.json({ error: "malformed id" }, { status: 400 });
    case "P0002": // no_data_found
      return Response.json({ error: pg.message }, { status: 404 });
    case "22023": // invalid_parameter_value: wrong workflow state
    case "P0001":
      return Response.json({ error: pg.message }, { status: 422 });
  }
  console.error(e);
  return Response.json({ error: "internal error" }, { status: 500 });
}
