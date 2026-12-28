# Project Setup Guide

This guide walks you through setting up the Monte Carlo Retirement Simulator project on a new machine.

## 1. Prerequisites
- **Node.js** (v18+ recommended)
- **npm** (comes with Node.js)
- **Git**

## 2. Clone the Repository
```
git clone <your-repo-url>
cd Monte_Carlo
```

## 3. Install Dependencies
```
npm install
```

## 4. Development Workflow
- **Start the app in development mode:**
  ```
  npm start
  ```
- The Electron window should open with the React app. Hot Module Reloading (HMR) is enabled.

## 5. Build for Production
```
npm run make
```
- This will package the app for your OS (see Electron Forge config for details).

## 6. Troubleshooting
- If you see thousands of untracked files, ensure your `.gitignore` matches the project template.
- **Native module / ABI issues (`better-sqlite3`):** `better-sqlite3` is a native addon and one compiled binary matches only one Node ABI, but the app (Electron) and the tests (system Node) need different ABIs. This is handled automatically: the `pretest`/`preaudit` hooks rebuild for system Node and the `prestart` hook rebuilds for Electron (`scripts/ensure-native.js`, state tracked in `node_modules/.better-sqlite3-built-for`). You should never need to rebuild manually. If you ever do, use:
  - for the app: `npx @electron/rebuild -f -w better-sqlite3` (or `node scripts/ensure-native.js electron`)
  - for the tests: `npm rebuild better-sqlite3` (or `node scripts/ensure-native.js node`)
  If the marker file and reality ever diverge (e.g. after `npm run make`, which rebuilds natively itself), just run the appropriate command above.
- **Historical engine returns no results / app launches with empty data:** the historical seed may not have run. Delete `%APPDATA%\monte_carlo\monte-carlo.db` and relaunch — the app will recreate and reseed the database from scratch.

## 7. Additional Notes
- **Database initialization is fully automatic.** On first launch, the app creates the SQLite database at `%APPDATA%\monte_carlo\monte-carlo.db`, runs all schema migrations, and seeds the Damodaran historical returns dataset (1928–2024, 97 rows). No manual setup step is required. Migrations are tracked in a `_migrations` table inside the DB and are skipped on subsequent launches if already applied.
- **Inspecting the database manually:** use a SQLite GUI such as [DB Browser for SQLite](https://sqlitebrowser.org/) pointed at `%APPDATA%\monte_carlo\monte-carlo.db`. Avoid ad-hoc `node` scripts against the DB — the `better-sqlite3` ABI must match whatever runtime last ran the `ensure-native` hook (see Troubleshooting above).
- Forge configuration lives in `forge.config.js` (the former duplicate `forge.config.ts` was removed — `.js` was always the file Electron Forge actually used).
- For Windows installer, see the packaging section in the implementation plan.

---
For more details, see `planning/implementation-plan.md`.
