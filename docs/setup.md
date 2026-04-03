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
- If you have issues with native modules (e.g., `better-sqlite3`), try:
  ```
  npm rebuild
  ```

## 7. Additional Notes
- The SQLite database is created automatically in your user data directory.
- For Windows installer, see the packaging section in the implementation plan.

---
For more details, see `planning/implementation-plan.md`.
