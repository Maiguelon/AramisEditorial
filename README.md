# Editorial Cockpit MVP

**Walkthrough:** [Watch the product walkthrough on Loom](https://www.loom.com/share/ae1ff2dab0b84381a2bbbad6dc5a79b0)

An internal editorial cockpit for agencies, content teams, and technical portfolios that want to show a real AI-assisted workflow for planning, writing, and reviewing social content.

The cockpit organizes clients, commercial plans, editorial periods, and content pieces. On top of that operational layer, it runs a backend-validated agent system: Planner, Writer, Story Adapter, and a deterministic Orchestrator.

The app can run fully in `stub` mode for safe public demos with no AI tokens, or with OpenAI providers for real generation.

> The interface is in English for reviewers, recruiters, and open-source users. Existing client content, editorial guidelines, and agent-generated content retain their original language. API routes and stored status values remain unchanged.

**Live demo:** [aramis-editorial.vercel.app](https://aramis-editorial.vercel.app) - runs in deterministic `stub` mode, so anyone can click through the full flow without consuming OpenAI tokens.

![Architecture diagram](public/architecture.png)

## What It Solves

Small and mid-sized editorial operations usually become messy in three places:

- deciding what should be published in a given period;
- turning client context into concrete posts, carousels, reels, and stories;
- reviewing drafts, captions, and story adaptations without losing strategic context.

The editorial cockpit centralizes that workflow:

- client onboarding and client profile management;
- editorial guidelines per client;
- commercial plans with post/reel volumes;
- editorial period creation;
- AI-assisted plan generation;
- manual review and editing before a plan is applied;
- piece-level draft, caption, and story generation;
- day-to-day editorial settings without exposing raw system prompts.

## Project Status

This is a functional MVP, not a full SaaS product yet.

Included:

- Next.js app with App Router;
- PostgreSQL persistence through Prisma;
- editorial cockpit;
- client management module;
- global editorial configuration screen;
- internal APIs for Planner, Writer, Story Adapter, and Orchestrator;
- `stub` and `openai` providers;
- Prisma migrations and seed scripts.

Not included yet:

- authentication;
- true multi-tenancy;
- role-based permissions;
- background job queue;
- image storage;
- billing;
- rate limiting.

If you deploy it with real data, protect access with authentication, Vercel Deployment Protection, middleware, or a private environment.

## Stack

- Next.js 16
- React 19
- TypeScript
- Prisma 7
- PostgreSQL
- OpenAI SDK
- Custom global CSS, no external UI kit

## Design Decisions

A few choices that shaped the system more than any line of code:

- **Operations pattern over direct generation.** The Planner does not write content pieces straight into the database. It returns reviewable operations (`create_piece`, `update_piece`, `mark_discarded`, `mark_rescheduled`), each with a `reason`. A human reviews and approves before anything persists. Trade-off: more steps, much better auditability and trust. This is the boundary that turns "AI suggestions" into "editorial decisions".
- **Strict JSON Schema for every LLM call.** Every agent (Planner, Writer, Story Adapter) returns shape-validated JSON. The backend rejects anything that breaks the contract. This kills entire classes of free-form drift in production.
- **Deterministic `stub` provider as a first-class citizen.** Every agent has two providers: `stub` (deterministic, free, no LLM call) and `openai`. They share the same contract. The public demo runs entirely in `stub` mode, so reviewers see the full UX without spending tokens. CI can run on stubs. Real generation is one env var away.
- **Agent separation by responsibility.** Planner decides, Writer drafts, Story Adapter transforms. One LLM call per concern, never a do-everything prompt. Each agent is small enough to reason about in isolation, and failures stay scoped.
- **Deterministic Orchestrator.** The Orchestrator that resolves events and triggers agent flows does not use an LLM. Routing rules belong in code; LLMs belong inside leaf nodes.
- **No auth in the MVP, by design.** Demo (`stub`, public) and internal (`openai`, protected) live as separate deployments from the same codebase, controlled by env vars and DB. Adding auth comes when there's a real user model to protect, not before.
- **Editorial settings exposed as a non-technical surface, hard rules kept in code.** Operators can tune voice, safety, and structural preferences from `/configuracion`. The contracts that prevent the system from breaking (JSON shape, format invariants) stay in code where they cannot be edited by accident.

## Main App Areas

### Editorial Cockpit

Route: `/`

The main operational workspace.

It supports:

- selecting editorial periods;
- creating a new period from an active commercial plan;
- generating an editorial plan;
- editing Planner operations before applying them;
- regenerating one planned piece with specific instructions;
- deciding whether a piece should generate stories;
- reviewing drafts, captions, and stories;
- saving iterations or approving work internally.

### Clients

Route: `/clientes`

It supports:

- listing clients by industry and status;
- creating clients;
- editing individual client profiles;
- maintaining editorial guidelines;
- creating commercial plans;
- reviewing periods and pieces for each client;
- adding retroactive content.

### Editorial Settings

Route: `/configuracion`

Designed for non-technical users and open-source demos.

It allows operators to adjust:

- base brand voice;
- safety rules;
- Planner objective;
- whether the Planner can use carousels or should only create single-page posts;
- story-generation criteria;
- draft structure;
- caption structure;
- story structure;
- extra temporary instructions per agent.

This screen does not expose the full raw prompts. Hard backend rules remain in code so users cannot break JSON contracts, persistence rules, or fixed output formats.

## Agent System

### Planner

The Planner proposes operations for an editorial period:

- `create_piece`
- `update_piece`
- `mark_discarded`
- `mark_rescheduled`

The backend validates the Planner JSON before anything is persisted.

### Writer

The Writer generates:

- `draft`
- `caption`
- partial revisions

Current hard draft-format rules:

- `carousel`: the first line must be `carrousel`, followed by `Slide 1`, content, two line breaks, `Slide 2`, and so on.
- `post`: the first line must be `una sola pagina`, with no slide labels.
- `reel`: phrases or beats must be separated by two line breaks.
- fixed formatting has priority over database editorial settings unless the user's specific request explicitly contradicts it.

### Story Adapter

The Story Adapter turns a content piece into story copy.

The output is stored in the piece's `historias` field.

### Orchestrator

The Orchestrator is deterministic. It resolves internal events and triggers Planner flows. It does not call an LLM directly.

## Stub Mode vs OpenAI Mode

Each agent can run in either mode:

- `stub`: deterministic, cheap, and safe for public demos;
- `openai`: real OpenAI generation.

By default, if no provider is configured as `openai`, modules fall back to `stub`.

Recommended public portfolio configuration:

```env
PLANNER_PROVIDER=stub
WRITER_PROVIDER=stub
STORY_ADAPTER_PROVIDER=stub
```

Recommended protected or real-use configuration:

```env
PLANNER_PROVIDER=openai
WRITER_PROVIDER=openai
STORY_ADAPTER_PROVIDER=openai
OPENAI_API_KEY=your_api_key
```

## Requirements

- Node.js 20+
- npm
- PostgreSQL
- a valid `DATABASE_URL`
- optional: `OPENAI_API_KEY`

## Quick Start

Install dependencies:

```bash
npm install
```

Create a local environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Set `DATABASE_URL` in `.env`.

Example:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/aramis_editorial_mvp"
```

Generate Prisma Client:

```bash
npm run db:generate
```

Apply migrations:

```bash
npm run db:migrate
```

For deploy or non-interactive environments:

```bash
npx prisma migrate deploy
```

Seed base lookup data:

```bash
npm run db:seed:lookups
```

Optionally seed demo data:

```bash
npm run db:seed:test-data
```

Start the development server:

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

## Environment Variables

Minimum required variable:

```env
DATABASE_URL="postgresql://user:password@host:5432/db"
```

Agent providers:

```env
PLANNER_PROVIDER=stub
WRITER_PROVIDER=stub
STORY_ADAPTER_PROVIDER=stub
```

OpenAI configuration (set models to whatever your org has access to):

```env
OPENAI_API_KEY=your_api_key
OPENAI_MODEL_PLANNER=gpt-5.4
OPENAI_MODEL_WRITER=gpt-5.4
OPENAI_MODEL_WRITER_DRAFT=gpt-5.4
OPENAI_MODEL_WRITER_CAPTION=gpt-5.4-mini
OPENAI_MODEL_WRITER_REVISE=gpt-5.4
OPENAI_MODEL_STORY_ADAPTER=gpt-5.4-mini
```

Optional reasoning effort:

```env
OPENAI_REASONING_EFFORT_PLANNER=medium
OPENAI_REASONING_EFFORT_WRITER=medium
OPENAI_REASONING_EFFORT_STORY_ADAPTER=medium
```

Accepted values:

```text
none, minimal, low, medium, high, xhigh
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts the Next.js development server |
| `npm run build` | Builds the production app |
| `npm run start` | Serves the production build |
| `npm run lint` | Runs ESLint |
| `npm run test:integration` | Runs the API workflow tests against a temporary local database |
| `npm run test:browser` | Runs the cockpit workflow in a headless browser |
| `npm run db:generate` | Generates Prisma Client |
| `npm run db:migrate` | Creates/applies development migrations |
| `npm run db:studio` | Opens Prisma Studio |
| `npm run db:seed:lookups` | Seeds base lookup/status data |
| `npm run db:seed:test-data` | Seeds demo data |

The test suites create and remove their own PostgreSQL databases and use stub providers. Set `EDITORIAL_TEST_DATABASE_URL` to a local PostgreSQL connection with permission to create databases, or use the local connection in `.env`. Run `npx playwright install chromium` once for the browser suite. To use an installed browser, set `PLAYWRIGHT_CHANNEL` to `msedge` or `chrome` instead.

## Project Structure

```text
src/
  app/
    api/                         Internal API routes
    clientes/                    Client pages
    configuracion/               Editorial settings
    page.tsx                     Editorial cockpit
  components/
    editorial/                   Cockpit components
    cliente-ficha.tsx            Individual client profile
    clientes-hub.tsx             Client hub
    configuracion-editorial-panel.tsx
  lib/
    openai.ts                    OpenAI client and normalized errors
    prisma.ts                    Prisma Client with pg adapter
  server/
    modules/
      cliente/
      configuracion-editorial/
      input-manual/
      orquestador/
      periodo-editorial/
      pieza-contenido/
      plan-comercial/
      planner/
      rubro/
      story-adapter/
      writer/
prisma/
  migrations/
  seeds/
  schema.prisma
```

## Data Model Summary

Main entities:

- `Rubro`
- `Cliente`
- `LineamientoCliente`
- `PlanComercial`
- `PeriodoEditorial`
- `InputManual`
- `Tema`
- `PiezaContenido`
- `ConfiguracionEditorial`

One important V1 decision: there is no separate persisted "period plan" table. The current plan for a period is represented by the `PiezaContenido` records associated with that `PeriodoEditorial`.

## Recommended Workflow

1. Create or edit a client.
2. Define editorial guidelines.
3. Create an active commercial plan.
4. Create an editorial period.
5. Generate a plan from the cockpit.
6. Review the Planner operations.
7. Edit or regenerate planned pieces if needed.
8. Apply the plan and generate content.
9. Review draft, caption, and stories.
10. Approve internally.

## Internal API

Routes return JSON envelopes:

```json
{ "data": {} }
```

or:

```json
{ "error": "message" }
```

Main routes:

| Route | Method | Purpose |
| --- | --- | --- |
| `/api/clientes` | `GET`, `POST` | List and create clients |
| `/api/clientes/[id]` | `GET`, `PUT` | Read/update one client |
| `/api/rubros` | `GET` | List industries |
| `/api/planes-comerciales` | `GET`, `POST` | Commercial plans |
| `/api/periodos-editoriales` | `GET`, `POST` | Editorial periods |
| `/api/piezas-contenido` | `GET`, `POST` | Content pieces |
| `/api/piezas-contenido/[id]` | `PUT` | Update a piece |
| `/api/piezas-contenido/pendientes` | `GET` | Review snapshot |
| `/api/planner/run` | `POST` | Run Planner |
| `/api/planner/apply` | `POST` | Apply Planner proposal |
| `/api/writer/run` | `POST` | Run Writer |
| `/api/story-adapter/run` | `POST` | Run Story Adapter |
| `/api/orquestador/run` | `POST` | Run Orchestrator |
| `/api/configuracion-editorial` | `GET`, `PUT` | Global editorial settings |

Writer preview example:

```bash
curl -X POST http://localhost:3000/api/writer/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"draft","idPieza":1,"persist":false,"provider":"stub"}'
```

Planner preview example:

```bash
curl -X POST http://localhost:3000/api/planner/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"replan","idPeriodo":1,"persist":false,"provider":"stub","instructions":"add one extra piece about consultation questions"}'
```

## Editorial Configuration

Editorial configuration lives in a single global `configuracion_editorial` row.

It is automatically created with defaults when requested for the first time.

From `/configuracion`, users can adjust daily behavior without editing code:

- voice;
- safety;
- planning objective;
- feed formats;
- story criteria;
- draft/caption structure;
- temporary extra instructions.

Hard backend rules still take priority. This prevents a non-technical setting from breaking JSON schemas, persistence contracts, or fixed draft formatting.

## Deployment

### Recommended Vercel Demo Setup

1. Create a Vercel project.
2. Connect the repository.
3. Create a remote PostgreSQL database, such as Neon, Supabase, or another managed PostgreSQL provider.
4. Configure environment variables.
5. Run migrations:

```bash
npx prisma migrate deploy
```

The production build script generates Prisma Client and builds Next.js. It does not seed data. For a demo database, run seeds once against the remote `DATABASE_URL` after migrations:

```bash
DATABASE_URL="postgresql://..." npm run db:seed:lookups
DATABASE_URL="postgresql://..." npm run db:seed:test-data
```

On Windows PowerShell:

```powershell
$env:DATABASE_URL="postgresql://..."
npm run db:seed:lookups
npm run db:seed:test-data
```

For a public portfolio demo:

- use a demo database;
- keep providers in `stub` mode;
- do not upload real client data;
- protect the deployment if OpenAI is enabled.

For real usage:

- separate demo and production deployments;
- use different databases;
- set `OPENAI_API_KEY`;
- add authentication before exposing the app.

## Security And Data Notes

Do not commit:

- `.env`;
- real database dumps;
- screenshots with private client data;
- OpenAI keys;
- real confidential client data.

If you publish the repository as open source:

- include `.env.example`;
- use anonymized seeds;
- add a license;
- state clearly that authentication is not included;
- keep stubs as the safe default for demos.

## Troubleshooting

### `DATABASE_URL is not defined`

The `.env` file is missing or the variable is not loaded.

### Prisma does not recognize a new table

Regenerate Prisma Client:

```bash
npm run db:generate
```

If the dev server was already running, restart it.

### 500 after a migration

In development, Next.js may keep an old Prisma Client in memory. Restart `npm run dev`.

### OpenAI returns 401, 403, or 429

Check:

- `OPENAI_API_KEY`;
- project permissions;
- billing/quota;
- whether you should temporarily use `provider="stub"`.

### Initial data is missing

Run:

```bash
npm run db:seed:lookups
npm run db:seed:test-data
```

## Suggested Roadmap

- Simple auth for protected demos.
- Contract tests for Planner, Writer, and Story Adapter.
- Editorial settings import/export.
- Prompt/configuration versioning.
- Job queue for long generations.
- Run history screen.
- True multi-tenancy.
- Publishing/scheduling integrations for social platforms.

## Contributor Notes

The backend validates agent output before persistence. If you add a new agent, keep this pattern:

1. input type;
2. parser/validator;
3. `stub` provider;
4. `openai` provider;
5. strict JSON schema;
6. separate persistence step.

Do not let an LLM write directly to the database. That boundary is a core part of the MVP design.

---

Built by **Miguel Carretero** - [miguel_carretero@outlook.com](mailto:miguel_carretero@outlook.com)
