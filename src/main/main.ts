import { app, BrowserWindow } from 'electron';
import path from 'path';
import { openDb, closeDb, getDb } from './database/connection';
import { runMigrations } from './database/migrations/runner';
import { seedHistoricalData } from './database/seed/historical-data';
import { registerAllHandlers } from './ipc/register-all';

// VITE_DEV_SERVER_URL is set by @electron-forge/plugin-vite when running in dev mode
declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    win.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }

  // DevTools only in development — never in packaged builds.
  if (!app.isPackaged) {
    win.webContents.openDevTools({ mode: 'bottom' });
  }

  return win;
}

app.whenReady().then(() => {
  // Initialize database
  const dbPath = path.join(app.getPath('userData'), 'monte-carlo.db');
  openDb(dbPath);
  runMigrations();
  seedHistoricalData();

  const mainWindow = createWindow();
  registerAllHandlers(mainWindow, dbPath);
  mainWindow.focus();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    closeDb();
    app.quit();
  }
});
