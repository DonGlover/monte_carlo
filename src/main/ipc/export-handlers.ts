import { ipcMain, dialog, BrowserWindow } from 'electron';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import { getDb } from '../database/connection';
import { SimulationRun, Scenario } from '../../renderer/types/models';

declare const MAIN_WINDOW_VITE_DEV_SERVER_URL: string;
declare const MAIN_WINDOW_VITE_NAME: string;

let printWindow: BrowserWindow | null = null;

export function registerExportHandlers() {
  // Handle logging from print window
  ipcMain.on('print-log', (_event, message: string) => {
    console.log(`[Print Window] ${message}`);
  });

  ipcMain.handle('export:pdf', async (_event, runId: number, mode: 'results-only' | 'full-report') => {
    if (printWindow) {
      // A print job is already in progress, prevent a new one.
      dialog.showErrorBox('Print In Progress', 'Another print job is already in progress. Please wait for it to complete.');
      return;
    }

    const db = getDb();
    const run = db.prepare('SELECT * FROM simulation_runs WHERE id = ?').get(runId) as SimulationRun | undefined;
    if (!run) {
      console.error(`Run with ID ${runId} not found.`);
      return;
    }
    const scenario = db.prepare('SELECT * FROM scenarios WHERE id = ?').get(run.scenario_id) as Scenario | undefined;
    const trials = db.prepare('SELECT * FROM trial_results WHERE run_id = ?').all(runId);
    const runWithTrials = { ...run, trials };

    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Export PDF Report',
      defaultPath: `monte-carlo-report-run-${runId}.pdf`,
      filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    });
    
    if (canceled || !filePath) {
      console.log('Print canceled by user.');
      return;
    }
    
    console.log('Creating print window...');
    printWindow = new BrowserWindow({
      width: 1200,
      height: 1600,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
      }
    });

    const scenarioName = scenario?.name || 'Unknown Scenario';
    console.log(`PDF will be saved to: ${filePath}`);

    // Remove any existing handler before registering a new one
    try {
      ipcMain.removeHandler('do-print');
      console.log('Removed existing do-print handler.');
    } catch (e) {
      // Handler didn't exist, that's fine
    }

    const doPrintHandler = async () => {
        console.log('do-print handler triggered.');
        if (!printWindow) {
          console.error('do-print handler called but printWindow is null.');
          return;
        }
        try {
            console.log('Generating PDF...');
            const pdfBuffer = await printWindow.webContents.printToPDF({ pageSize: 'Letter', printBackground: true });
            console.log('PDF generated, writing to file...');
            fs.writeFileSync(filePath, pdfBuffer);
            console.log('PDF saved successfully.');
        } catch (error) {
            console.error('Failed to print to PDF:', error);
        } finally {
            if (printWindow) {
                console.log('Closing print window.');
                printWindow.close(); // This will trigger the 'closed' event
            }
        }
    };

    // Use handle instead of handleOnce and manage removal manually
    ipcMain.handle('do-print', doPrintHandler);

    // Use the same path logic as the main window for production builds.
    // pathToFileURL handles Windows drive letters and backslashes correctly
    // (a naive `file://${path}` string produces an invalid URL on win32).
    const rendererIndexPath = MAIN_WINDOW_VITE_DEV_SERVER_URL
      ? `${MAIN_WINDOW_VITE_DEV_SERVER_URL}/#/print-preview`
      : pathToFileURL(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`)).href + '#/print-preview';

    console.log(`Loading URL: ${rendererIndexPath}`);
    printWindow.loadURL(rendererIndexPath);

    printWindow.webContents.on('did-finish-load', () => {
      console.log('Print window finished loading. Sending print-request.');
      printWindow?.webContents.send('print-request', { run: runWithTrials, scenario, mode });
    });

    printWindow.on('closed', () => {
        console.log('Print window closed event fired.');
        printWindow = null;
        // Ensure the handler is removed when the window is closed, regardless of how.
        try {
          ipcMain.removeHandler('do-print');
          console.log('Removing do-print handler.');
        } catch (e) {
          // Handler already removed, that's fine
        }
    });
  });

  ipcMain.handle('export:csv', async (_event, runId: number) => {
    const db = getDb();
    const trials = db.prepare('SELECT * FROM trial_results WHERE run_id = ?').all(runId);

    if (trials.length === 0) throw new Error('No trial data for this run');

    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Export CSV',
      defaultPath: `simulation-run-${runId}.csv`,
      filters: [{ name: 'CSV Files', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return null;

    const header = 'trial_num,final_balance,depleted,depletion_year\n';
    const rows = trials
      .map((t: any) => `${t.trial_num},${t.final_balance},${t.depleted},${t.depletion_year ?? ''}`)
      .join('\n');
    fs.writeFileSync(filePath, header + rows, 'utf-8');
    return { filePath };
  });
}
