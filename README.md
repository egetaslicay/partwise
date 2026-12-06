# Partwise

A bill of materials and engineering change tool for vehicle programs. You load an assembly (by hand or from a STEP file), see mass and cost rolled up through every level, and propose changes that show their effect on each top-level product before anyone approves them.

![Assembly explorer](docs/explorer.png)

## Why I built it

Weight and cost roll-ups on a vehicle program usually live in spreadsheets exported from PLM. They're stale the moment someone edits a part, and it's hard to say what a single change does to the full vehicle when a part shows up in several sub-assemblies (one hinge, four doors and a liftgate). I wanted that math to live in the database, so the explorer, the change preview and the final apply all use the same SQL.

## What it does

- **BOM explorer.** A multi-level tree with per-node mass and cost, filters, and a flag for parts with no mass. Click a part to see where it's used (summed across every path) and its edit history.
- **Change requests (ECRs).** Pick parts, type new values, and the impact on every affected top-level assembly updates as you type. Requests go draft → submitted → applied/rejected. Applying bumps revisions and writes an audit trail. If a part was edited after the request was written, apply refuses it as stale.
- **CAD import.** Drop a STEP file (AP203/AP214/AP242). A Go service parses it and pulls out the product structure (`PRODUCT` → `PRODUCT_DEFINITION` → `NEXT_ASSEMBLY_USAGE_OCCURRENCE`). You check the tree, and then it's merged into the program's BOM in one transaction.
- **Live updates.** Status changes are sent with `pg_notify`. The web server holds one `LISTEN` connection and fans events out to browsers over SSE.

| Dashboard | Change preview | STEP import |
| --- | --- | --- |
| ![](docs/dashboard.png) | ![](docs/change-new.png) | ![](docs/cad-import.png) |

## How it's put together

```
web/                    Next.js 16 (App Router), React 19, TypeScript, Redux Toolkit
  drizzle/              SQL migrations: schema, functions, views, triggers
  src/db/               Drizzle schema, pg pool, seed data
  src/server/           queries and services (server-only)
  src/app/api/          REST route handlers + SSE
  src/store/            Redux slices: explorer tree state, change draft, live events
  test/                 Vitest, against a real Postgres
services/cad-ingest/    Go 1.25, STEP lexer/parser + assembly extraction, HTTP API
deploy/k8s/             Deployments, services, migration job (kustomize)
.github/workflows/      CI
```

### The database does the heavy lifting

Most of the logic lives in Postgres, in migrations under `web/drizzle/`:

| Object | What it's for |
| --- | --- |
| `bom_explode(root)` | Recursive CTE that walks the tree with extended quantities and a cycle guard on the path, ordered by find number |
| `assembly_rollup(root)` | Total mass and cost, part count, depth, and how many leaves are missing mass |
| `v_where_used` | Every (part, ancestor) pair with how many of the part one ancestor uses |
| `v_assembly_rollups` | Rollup for every assembly, flagged when it's top-level |
| `bom_lines_prevent_cycle` | Trigger that rejects an edge if the child already contains the parent |
| `audit_row()` | Row history for parts and BOM lines. The actor comes from `set_config('partwise.user', …)` inside the transaction |
| `change_request_impact(cr)` | Pushes each edit (mass, cost or quantity) up every path to every top-level assembly |
| `apply_change_request(cr, approver)` | Checks the status and stale values, applies the edits, bumps revisions, all in one transaction |
| `notify_change_request()` | `pg_notify('partwise_events', …)` on status change |

The live preview on the change form doesn't reimplement any of this in TypeScript. It inserts a throwaway request inside a transaction, calls `change_request_impact`, and rolls back. The preview and the real result can't drift apart.

### cad-ingest

A small STEP (ISO 10303-21) parser written from scratch: a lexer, typed and complex entity instances, and `\X2\` unicode escapes. On top of it, an extractor builds the assembly tree. Several `NEXT_ASSEMBLY_USAGE_OCCURRENCE`s of the same child become one line with a quantity, and `QUANTIFIED_ASSEMBLY_COMPONENT_USAGE` quantities are read from their measure entity. It only needs product structure, not geometry, so it skips the B-rep entirely.

On an 11 MB synthetic file it runs at about 29 MB/s after profiling. The first version built a map on every token. `go test ./internal/assembly -bench .` reproduces it.

## Running it

With Docker:

```bash
SEED=1 docker compose up --build
```

Then open http://localhost:3000.

Without Docker (Postgres 16 on localhost, Node 22, Go 1.25):

```bash
cd web && cp .env.example .env.local && npm install
npm run db:migrate && npm run db:seed
npm run dev
```

```bash
cd services/cad-ingest && go run ./cmd/cad-ingest
```

The seed loads two programs: a compact EV crossover (about 1,150 parts, 62 unique) and a stationary storage unit that reuses the same battery modules. That makes where-used and cross-program impact show up right away. Try a sample STEP file from `services/cad-ingest/testdata/` on the import page.

## Tests

```bash
cd web && npm test        # needs a partwise_test database; set TEST_DATABASE_URL to point elsewhere
cd services/cad-ingest && go test -race ./...
```

The web tests run against a real Postgres: the SQL functions, triggers, the change workflow, CAD import (including rollback on a cycle) and the Redux slices. CI runs these, lint, typecheck, `next build`, Go vet and race tests, and builds all three images.

## API

| Method | Path | |
| --- | --- | --- |
| GET | `/api/programs` | programs with top-level rollups |
| GET | `/api/assemblies/:id/bom` | rollup and exploded rows |
| GET | `/api/parts/:id` | part, where-used, history |
| GET | `/api/parts/search?programId&q` | |
| GET, POST | `/api/change-requests` | list (filter by `programId`, `status`) / create |
| GET | `/api/change-requests/:id` | request, items, impact |
| POST | `/api/change-requests/:id/items` | add items to a draft |
| DELETE | `/api/change-requests/:id/items/:itemId` | |
| POST | `/api/change-requests/:id/{submit,apply,reject}` | body `{ "by": "name" }` |
| POST | `/api/impact-preview` | impact of unsaved items |
| POST | `/api/cad/parse` | multipart STEP upload, returns the tree |
| POST | `/api/cad/import` | merge a parsed tree into a program |
| GET | `/api/events` | server-sent events |

Database rule violations come back as proper status codes: a cycle or a stale change is a 409, and a bad workflow state is a 422.

## Not done yet

- Auth. Names are typed in by hand right now.
- Units other than kg and USD.
- Reading mass properties out of STEP files (`MASS_MEASURE` on product definitions) to fill in mass on import.
