# StagePlot Pro

A full-stack web application for building live-production stage plots and patch information.

## Phase 1 Status

Implemented:

- React + TypeScript application shell
- Dark three-panel production UI
- React Flow stage canvas
- Equipment library with category search
- Drag-and-drop and double-click equipment placement
- Equipment property editing
- Project metadata editing
- SQLite project persistence
- REST API for project CRUD
- Grid toggle and canvas zoom/pan
- Shared domain contracts and equipment catalog

## Phase 2 Status

Implemented:

- Custom equipment canvas nodes with connector handles
- Drag-and-drop cable connections between compatible handles
- Smooth visual cable edges
- Connection selection and edge deletion
- Cable type, signal type, and label editing
- Source and destination equipment details in the inspector
- Snap-to-grid and React Flow pan/zoom controls

## Phase 3 Status

Implemented:

- Patch list editor in a focused workspace dialog
- Automatic patch generation from canvas connections
- Channel numbers with 1-N renumbering
- Manual patch row creation and deletion
- Editable source, destination, cable, signal, and notes fields
- Patch entries included in project save/load persistence

## Phase 4 Status

Implemented:

- Server-side PDF generation with PDFKit
- Multi-page output for stage plot, equipment legend, and patch/signal-flow information
- Company logo upload and logo placement in the PDF header
- Signal and cable visualization on the exported stage plot
- Toolbar PDF export that saves unsaved projects before download
- `GET /api/v1/projects/:id/pdf` export endpoint

## Phase 5 Status

Implemented:

- Excel-compatible UTF-8 CSV patch export with BOM and CRLF rows
- Quoted field parsing for CSV import
- `GET /api/v1/projects/:id/csv` export endpoint
- `POST /api/v1/projects/:id/patch-import` import endpoint
- Duplicate channel, missing source/destination, and malformed header validation
- Bulk cable, signal, and notes editing in the patch dialog
- Patch import and export controls in the toolbar

## Phase 6 Status

Implemented:

- Project duplication with remapped nested IDs
- Undo/redo history for project edits
- Ctrl/Cmd+Z and Ctrl/Cmd+Y shortcuts
- Equipment copy/paste with Ctrl/Cmd+C and Ctrl/Cmd+V
- Custom equipment templates saved in browser local storage
- Custom template save action in the equipment library
- Phase 6 toolbar and workspace status

## Equipment Images and Multiple I/O

- Equipment blocks support PNG, JPEG, and WebP image uploads
- Uploaded images persist with the equipment and appear on canvas and PDF exports
- The properties inspector supports adding, renaming, retyping, changing direction, and removing connectors
- Existing React Flow IDs remain stable as `${connectorId}:source` and `${connectorId}:target`, preserving saved wiring

## Cable Compatibility and Trunking

- Canvas and API connection saves reject incompatible connector families, including XLR to Ethernet
- Standard connectors require matching physical families such as XLR, Ethernet, SDI, AES, DMX, or video
- Multicore trunk connectors support a configurable channel count and can only connect to another compatible trunk
- Trunk connections use cable labels such as `XLR Multicore Trunk (8 ch)`

## Stack

- React 19, TypeScript, Vite
- React Flow
- Zustand
- Tailwind CSS
- Node.js, Express
- SQLite with better-sqlite3
- Zod

## Project Structure

```text
apps/
  web/       React editor
  api/       Express REST API
packages/
  shared/    Shared domain types and equipment catalog
docs/
  ARCHITECTURE.md
```

## Desktop Deployment

- Development desktop launch: `npm run desktop:dev`
- Unpacked Windows build: `npm run desktop:pack`
- Installer and portable executable: `npm run desktop:dist`
- Portable-only executable: `npm run desktop:portable`

Packaged builds include Electron, Express, SQLite, PDF/CSV services, and the web application. The end user does not need Node.js or npm. Projects are stored in the operating system's per-user application data directory.

## One-Click Browser Launch

Windows users can double-click `Start-StagePlot.bat`. The launcher installs dependencies if needed, starts the API and Vite server, waits for readiness, and opens `http://localhost:5173`.

PowerShell alternative:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-StagePlot.ps1
```

To stop the servers, close the launcher terminal.

## Setup

Requirements:

- Node.js 20 or newer
- npm 10 or newer

Install and run:

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`. The API runs on `http://localhost:4000`.

Configuration is optional. Copy `.env.example` to `.env` and adjust:

```text
PORT=4000
WEB_ORIGIN=http://localhost:5173
DATABASE_PATH=./data/stageplot.db
```

Useful commands:

```powershell
npm run build
npm run typecheck
npm run dev
npm run dev -w @stageplot/api
npm run dev -w @stageplot/web
```

## API

- `GET /api/v1/health`
- `GET /api/v1/projects`
- `POST /api/v1/projects`
- `GET /api/v1/projects/:id`
- `PUT /api/v1/projects/:id`
- `DELETE /api/v1/projects/:id`

## Development Sequence

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the implementation roadmap and Phase 1 database/API boundaries.
