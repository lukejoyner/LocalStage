# StagePlot Pro Architecture

## 1. Goals

StagePlot Pro is a production tool for maintaining stage plots and patch records across audio, video, lighting, and network disciplines. The architecture prioritizes fast canvas editing, auditable project data, service boundaries, and a straightforward upgrade from SQLite to PostgreSQL.

## 2. Technology Choices

- **React + TypeScript:** type-safe, component-driven editing UI.
- **Vite:** fast local development and optimized static builds.
- **React Flow:** established node, edge, pan, zoom, selection, and drag-and-drop primitives.
- **Zustand:** small, typed editor store with low boilerplate and no provider ceremony.
- **Node.js + Express:** thin REST API that can run locally or in a production container.
- **SQLite / better-sqlite3:** zero-configuration local persistence for Phase 1; SQL repository interfaces isolate future PostgreSQL work.
- **Tailwind CSS:** consistent, responsive styling in a dark operator-oriented interface.
- **PDFKit / pdf-lib:** reserved for server-side and browser-assisted export in later phases.
- **Zod:** shared request and domain validation at API boundaries.

## 3. Monorepo Layout

```text
stageplot-pro/
├── package.json
├── apps/
│   ├── web/                 # React application
│   │   ├── src/
│   │   │   ├── components/  # Layout, canvas, panels, toolbar
│   │   │   ├── features/    # Project and equipment workflows
│   │   │   ├── services/    # API and canvas adapters
│   │   │   ├── stores/      # Zustand state
│   │   │   ├── types/       # Frontend domain contracts
│   │   │   └── App.tsx
│   │   └── vite.config.ts
│   └── api/                 # Express application
│       ├── src/
│       │   ├── db/          # SQLite setup, migrations, repositories
│       │   ├── domain/      # Domain types and validation
│       │   ├── export/      # PDF/CSV exporters (later phases)
│       │   ├── routes/      # REST controllers
│       │   └── server.ts
│       └── package.json
├── packages/
│   └── shared/              # Contracts shared by web and API
└── docs/
```

## 4. Clean Architecture Boundaries

- Components render state and emit intent; they do not access SQLite or HTTP directly.
- Zustand stores coordinate editor state and call application services.
- API service modules are the only frontend HTTP boundary.
- Express routes validate input and delegate to domain/repository services.
- Repositories encapsulate SQL. SQLite is selected through configuration today and can be replaced by a PostgreSQL implementation without route changes.
- Equipment placement and canvas mutation logic belong in canvas services, not UI components.
- Export logic stays in export services and never in React components or routes.

## 5. Core Domain

The domain includes projects, equipment, connectors, connections, patch entries, and project versions. Equipment coordinates use a fixed canvas coordinate system, independent of viewport zoom. Connector coordinates are normalized relative to equipment or stored as local offsets; this keeps serialized plots stable as nodes are moved or zoomed.

## 6. API

Base path: `/api/v1`

- `GET /health`
- `GET /projects`
- `POST /projects`
- `GET /projects/:id`
- `PUT /projects/:id`
- `DELETE /projects/:id`
- `GET /projects/:id/equipment`
- `PUT /projects/:id/equipment`
- `GET /projects/:id/connections`
- `PUT /projects/:id/connections`
- `GET /projects/:id/patch-entries`
- `PUT /projects/:id/patch-entries`

Equipment and connections are saved as snapshots for phase 1. Later versions can add granular equipment and connection endpoints and optimistic concurrency.

## 7. Database Strategy

SQLite tables are migrated at API startup. Initial tables:

- `projects`
- `equipment`
- `connectors`
- `connections`
- `patch_entries`
- `project_versions`

Foreign keys, transaction boundaries, timestamps, and JSON snapshot fields are included in the initial design. PostgreSQL migration should retain the same repository interfaces and use equivalent relational constraints plus JSONB for future canvas snapshots.

## 8. Authentication Boundary

Authentication is intentionally absent in Phase 1. All protected route boundaries should eventually move behind middleware that injects a verified `userId` and workspace membership. Project ownership and role-based authorization should be enforced in repositories rather than React.

## 9. Implementation Roadmap

1. **Phase 1:** shell, responsive layout, canvas, library, project CRUD, SQLite persistence.
2. **Phase 2:** connector handles, React Flow edges, cable metadata, zoom/pan, grid/snap.
3. **Phase 3:** patch editor, derived patch entries, channel numbering, bulk updates.
4. **Phase 4:** server or browser PDF export, multi-page plots, logos, legends, signal-flow diagrams.
5. **Phase 5:** CSV import/export, Excel-compatible formatting, patch validation and diagnostics.
6. **Phase 6:** templates, custom symbols, library management, duplication, undo/redo, versions, keyboard workflows.

## 10. Security and Production Readiness

- Validate every external payload with Zod.
- Restrict CORS origins through configuration.
- Use Helmet and rate limiting before public deployment.
- Parameterize all SQL and enable SQLite foreign keys.
- Store configuration in environment variables.
- Add OpenAPI, integration tests, migration tooling, structured logs, and request IDs after Phase 1.
