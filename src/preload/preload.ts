import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
    simulationDeleteRun: (runId: number) => ipcRenderer.invoke('simulation:delete_run', runId),
  // Scenarios
  scenarioList: () => ipcRenderer.invoke('scenario:list'),
  scenarioGet: (id: number) => ipcRenderer.invoke('scenario:get', id),
  scenarioCreate: (name: string) => ipcRenderer.invoke('scenario:create', name),
  scenarioUpdate: (id: number, fields: Record<string, unknown>) => ipcRenderer.invoke('scenario:update', id, fields),
  scenarioDelete: (id: number) => ipcRenderer.invoke('scenario:delete', id),
  scenarioDuplicate: (id: number) => ipcRenderer.invoke('scenario:duplicate', id),

  // Persons
  personUpsert: (data: Record<string, unknown>) => ipcRenderer.invoke('person:upsert', data),
  personDelete: (scenarioId: number, slot: number) => ipcRenderer.invoke('person:delete', scenarioId, slot),

  // Accounts
  accountList: (scenarioId: number) => ipcRenderer.invoke('account:list', scenarioId),
  accountUpsert: (data: Record<string, unknown>) => ipcRenderer.invoke('account:upsert', data),
  accountDelete: (id: number) => ipcRenderer.invoke('account:delete', id),
  accountReorder: (ids: number[]) => ipcRenderer.invoke('account:reorder', ids),

  // Income Streams
  incomeStreamList: (scenarioId: number) => ipcRenderer.invoke('income_stream:list', scenarioId),
  incomeStreamUpsert: (data: Record<string, unknown>) => ipcRenderer.invoke('income_stream:upsert', data),
  incomeStreamDelete: (id: number) => ipcRenderer.invoke('income_stream:delete', id),
  incomeStreamReorder: (ids: number[]) => ipcRenderer.invoke('income_stream:reorder', ids),

  // Budget Items
  budgetItemList: (scenarioId: number) => ipcRenderer.invoke('budget_item:list', scenarioId),
  budgetItemUpsert: (data: Record<string, unknown>) => ipcRenderer.invoke('budget_item:upsert', data),
  budgetItemDelete: (id: number) => ipcRenderer.invoke('budget_item:delete', id),
  budgetItemReorder: (ids: number[]) => ipcRenderer.invoke('budget_item:reorder', ids),

  // Stock Lots
  stockLotList: (scenarioId: number) => ipcRenderer.invoke('stock_lot:list', scenarioId),
  stockLotUpsert: (data: Record<string, unknown>) => ipcRenderer.invoke('stock_lot:upsert', data),
  stockLotDelete: (id: number) => ipcRenderer.invoke('stock_lot:delete', id),
  stockLotReorder: (ids: number[]) => ipcRenderer.invoke('stock_lot:reorder', ids),

  // Simulation
  simulationRun: (scenarioId: number, engine: string, note: string | null) =>
    ipcRenderer.invoke('simulation:run', scenarioId, engine, note),
  simulationRuns: (scenarioId: number) => ipcRenderer.invoke('simulation:runs', scenarioId),
  simulationTrials: (runId: number) => ipcRenderer.invoke('simulation:trials', runId),
  simulationSingleTrial: (scenarioId: number, engine: string) =>
    ipcRenderer.invoke('simulation:singleTrial', scenarioId, engine),
  onSimulationProgress: (callback: (progress: { completedTrials: number; totalTrials: number }) => void) => {
    const listener = (_event: any, progress: any) => callback(progress);
    ipcRenderer.on('simulation:progress', listener);
    return () => ipcRenderer.removeListener('simulation:progress', listener);
  },
  // App
  appReset: () => ipcRenderer.invoke('app:reset'),
  appImportJson: () => ipcRenderer.invoke('app:import_json'),
  appImportJsonSave: () => ipcRenderer.invoke('app:import_json_save'),
  // Export
  exportCsv: (runId: number) => ipcRenderer.invoke('export:csv', runId),
  exportPdf: (runId: number, mode: 'results-only' | 'full-report') => ipcRenderer.invoke('export:pdf', runId, mode),
  onPrintRequest: (callback: (data: any) => void) => {
    const listener = (_event: any, data: any) => callback(data);
    ipcRenderer.on('print-request', listener);
    // The returned unsubscribe removes the WRAPPER listener. (The former
    // offPrintRequest(rawCallback) was a no-op — the raw callback was never
    // registered — and leaked the listener on unmount.)
    return () => ipcRenderer.removeListener('print-request', listener);
  },
  doPrint: () => ipcRenderer.invoke('do-print'),
  logToPrint: (message: string) => ipcRenderer.send('print-log', message),
});
