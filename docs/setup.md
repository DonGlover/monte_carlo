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
- If you have issues with native modules (e.g., `better-sqlite3`), rebuild against Electron's Node ABI (not the system Node):
  ```
  npx @electron/rebuild
  ```
  Do **not** use `npm rebuild` — it targets the wrong ABI and will not fix the issue.
- **Historical engine returns no results / app launches with empty data:** the historical seed may not have run. Delete `%APPDATA%\monte_carlo\monte-carlo.db` and relaunch — the app will recreate and reseed the database from scratch.

## 7. Additional Notes
- **Database initialization is fully automatic.** On first launch, the app creates the SQLite database at `%APPDATA%\monte_carlo\monte-carlo.db`, runs all schema migrations, and seeds the Damodaran historical returns dataset (1928–2024, 97 rows). No manual setup step is required. Migrations are tracked in a `_migrations` table inside the DB and are skipped on subsequent launches if already applied.
- **Inspecting the database manually:** use a SQLite GUI such as [DB Browser for SQLite](https://sqlitebrowser.org/) pointed at `%APPDATA%\monte_carlo\monte-carlo.db`. Do not use `node` to run scripts against the DB — `better-sqlite3` is compiled against Electron's Node ABI and will fail under the system Node.
- The repo contains both `forge.config.js` and `forge.config.ts`. The `.js` file takes priority and is the one that is actually used by Electron Forge. If you need to change the Forge configuration, edit `forge.config.js` — changes to the `.ts` file are silently ignored.
- For Windows installer, see the packaging section in the implementation plan.

---
For more details, see `planning/implementation-plan.md`.
