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

## 7. Additional Notes
- The SQLite database is created automatically at `%APPDATA%\monte_carlo\monte-carlo.db`.
- The repo contains both `forge.config.js` and `forge.config.ts`. The `.js` file takes priority and is the one that is actually used by Electron Forge. If you need to change the Forge configuration, edit `forge.config.js` — changes to the `.ts` file are silently ignored.
- For Windows installer, see the packaging section in the implementation plan.

---
For more details, see `planning/implementation-plan.md`.
