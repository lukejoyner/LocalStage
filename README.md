# Local Stage

A full-stack web application built with AI assistance for creating live-production stage plots and patch information.

**Development version:** 1.1.0 (unreleased) · **Latest release:** [v1.0.0](https://github.com/lukejoyner/LocalStage/releases/tag/v1.0.0) · [Public GitHub repository](https://github.com/lukejoyner/LocalStage)

## Version history

### v1.1.0 (unreleased)

- Configurable left/right input and output connector sides
- Cleaner parallel cable routing with adjustable lane spacing
- A PDF wiring detail page for each area, with nested areas shown as referenced blocks

### [v1.0.0](https://github.com/lukejoyner/LocalStage/releases/tag/v1.0.0) (2026-11-27)

- Initial stable release of Local Stage
- Obstacle-aware cable routing, custom equipment import/export, labeled areas, patching, and project JSON import/export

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
- Custom alphanumeric patch numbers with 1-N renumbering
- Manual patch row creation and deletion
- Editable From, To, cable, signal, and notes fields for each patch leg
- Patch entries included in project save/load persistence

## Phase 4 Status

Implemented:

- Server-side PDF generation with PDFKit
- Multi-page output for stage plot, equipment legend, and patch/signal-flow information
- One wiring detail page per defined area, with nested areas shown as page-referenced blocks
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
- Versioned JSON project-file import and export
- Global node-label visibility toggle, saved in browser storage; hides equipment connector/port labels on the canvas and PDF while preserving cable labels
- Adjustable cable lane spacing, line weight, and cable-type colors, saved globally and applied to obstacle-aware orthogonal routes on the canvas and PDF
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

The configured native desktop installer targets are currently Windows NSIS and portable builds. On macOS and Linux, use the browser version from source as described below.

## One-Click Browser Launch

Windows users can double-click `Start-StagePlot.bat`. The launcher installs dependencies if needed, starts the API and Vite server, waits for readiness, and opens `http://localhost:5173`.

PowerShell alternative:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-StagePlot.ps1
```

To stop the servers, close the launcher terminal.

## Install and Run from Source

The browser version can be run on Windows, macOS, or Linux. You will need Git and Node.js 20 or newer with npm 10 or newer. Install Node.js from [nodejs.org](https://nodejs.org/) or use a version manager. Install Git from [git-scm.com](https://git-scm.com/downloads) if it is not already available.

```text
node --version
npm --version
```

### Windows

Install Git for Windows and Node.js, then open PowerShell, clone the repository, install dependencies, and start the web app and API:

```powershell
git clone https://github.com/lukejoyner/LocalStage.git
Set-Location LocalStage
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. The API runs at `http://localhost:4000`. Press `Ctrl+C` in PowerShell to stop both development servers.

Alternatively, after cloning, double-click `Start-StagePlot.bat` to install dependencies if needed and launch the browser version.

### macOS

Install Node.js. If Git is not installed, install the Xcode Command Line Tools with `xcode-select --install` or install Git from the official site. Then open Terminal and run:

```sh
git clone https://github.com/lukejoyner/LocalStage.git
cd LocalStage
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Press `Control+C` in Terminal to stop both development servers.

### Linux

Install Git from your distribution's package manager (for example, `sudo apt install git` on Debian/Ubuntu). Install Node.js 20 or newer with npm 10 or newer from nodejs.org or a Node.js version manager; distribution packages may provide older versions. Then run these commands in a terminal:

```sh
git clone https://github.com/lukejoyner/LocalStage.git
cd LocalStage
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Press `Ctrl+C` in the terminal to stop both development servers.

### Native build tools

Most installations use a prebuilt `better-sqlite3` binary. If `npm install` reports that it must compile `better-sqlite3`, install the native build tools for your platform and retry:

- Ensure Python 3 is installed and available on `PATH` for `node-gyp`.
- Windows: Visual Studio Build Tools with the **Desktop development with C++** workload.
- macOS: Xcode Command Line Tools (`xcode-select --install`).
- Debian/Ubuntu: `sudo apt install build-essential python3`.
- Fedora: install the **Development Tools** group and `python3`.

### Optional configuration and commands

Configuration is optional. Copy `.env.example` to `.env` and adjust the values:

```text
PORT=4000
WEB_ORIGIN=http://localhost:5173
DATABASE_PATH=./data/stageplot.db
```

PowerShell:

```powershell
Copy-Item .env.example .env
```

macOS/Linux:

```sh
cp .env.example .env
```

Useful commands, run from the repository root:

```sh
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
