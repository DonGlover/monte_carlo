// Typed wrapper around window.electronAPI
// All renderer code imports from here — never touches window.electronAPI directly.

import type { Scenario, ScenarioListItem, Person, Account, IncomeStream, BudgetItem, StockLot, SimulationRun, TrialResult } from './types/models';

declare global {
  interface Window {
    electronAPI: {
      scenarioList: () => Promise<ScenarioListItem[]>;
      scenarioGet: (id: number) => Promise<Scenario | null>;
      scenarioCreate: (name: string) => Promise<number>;
      scenarioUpdate: (id: number, fields: Record<string, unknown>) => Promise<Scenario>;
      scenarioDelete: (id: number) => Promise<void>;
      scenarioDuplicate: (id: number) => Promise<number>;

      personUpsert: (data: Record<string, unknown>) => Promise<number>;
      personDelete: (scenarioId: number, slot: number) => Promise<void>;

      accountList: (scenarioId: number) => Promise<Account[]>;
      accountUpsert: (data: Record<string, unknown>) => Promise<number>;
      accountDelete: (id: number) => Promise<void>;
      accountReorder: (ids: number[]) => Promise<void>;

      incomeStreamList: (scenarioId: number) => Promise<IncomeStream[]>;
      incomeStreamUpsert: (data: Record<string, unknown>) => Promise<number>;
      incomeStreamDelete: (id: number) => Promise<void>;
      incomeStreamReorder: (ids: number[]) => Promise<void>;

      budgetItemList: (scenarioId: number) => Promise<BudgetItem[]>;
      budgetItemUpsert: (data: Record<string, unknown>) => Promise<number>;
      budgetItemDelete: (id: number) => Promise<void>;
      budgetItemReorder: (ids: number[]) => Promise<void>;

      stockLotList: (scenarioId: number) => Promise<StockLot[]>;
      stockLotUpsert: (data: Record<string, unknown>) => Promise<number>;
      stockLotDelete: (id: number) => Promise<void>;
      stockLotReorder: (ids: number[]) => Promise<void>;

      simulationRun: (scenarioId: number, engine: string, note: string | null) => Promise<number>;
      simulationRuns: (scenarioId: number) => Promise<SimulationRun[]>;
      simulationTrials: (runId: number) => Promise<TrialResult[]>;
      simulationSingleTrial: (scenarioId: number, engine: string) => Promise<any>;
      onSimulationProgress: (callback: (progress: { completedTrials: number; totalTrials: number }) => void) => () => void;
      appReset: () => Promise<{ backupPath: string }>;
      appImportJson: () => Promise<ImportJsonPreview | null>;
      appImportJsonSave: () => Promise<{ scenarioId: number }>;
      exportCsv: (runId: number) => Promise<{ filePath: string } | null>;
      exportPdf: (runId: number, mode: 'results-only' | 'full-report') => Promise<{ filePath: string } | null>;
      simulationDeleteRun: (runId: number) => Promise<void>;
      onPrintRequest: (callback: (data: any) => void) => () => void;
      offPrintRequest: (callback: any) => void;
      doPrint: () => Promise<void>;
      logToPrint: (message: string) => void;
    };
  }
}

export interface ImportJsonPreview {
  scenarioName: string;
  householdType: string;
  personCount: number;
  accountTotal: number;
  incomeStreamCount: number;
  budgetItemCount: number;
  monthlyBudgetTotal: number;
  stockLotCount: number;
}

export const api = {
  // Scenarios
  scenarioList: (): Promise<ScenarioListItem[]> => window.electronAPI.scenarioList(),
  scenarioGet: (id: number): Promise<Scenario | null> => window.electronAPI.scenarioGet(id),
  scenarioCreate: (name: string): Promise<number> => window.electronAPI.scenarioCreate(name),
  scenarioUpdate: (id: number, fields: Record<string, unknown>): Promise<Scenario> =>
    window.electronAPI.scenarioUpdate(id, fields),
  scenarioDelete: (id: number): Promise<void> => window.electronAPI.scenarioDelete(id),
  scenarioDuplicate: (id: number): Promise<number> => window.electronAPI.scenarioDuplicate(id),

  // Persons
  personUpsert: (data: Record<string, unknown>): Promise<number> => window.electronAPI.personUpsert(data),
  personDelete: (scenarioId: number, slot: number): Promise<void> => window.electronAPI.personDelete(scenarioId, slot),

  // Accounts
  accountList: (scenarioId: number): Promise<Account[]> => window.electronAPI.accountList(scenarioId),
  accountUpsert: (data: Record<string, unknown>): Promise<number> => window.electronAPI.accountUpsert(data),
  accountDelete: (id: number): Promise<void> => window.electronAPI.accountDelete(id),
  accountReorder: (ids: number[]): Promise<void> => window.electronAPI.accountReorder(ids),

  // Income Streams
  incomeStreamList: (scenarioId: number): Promise<IncomeStream[]> => window.electronAPI.incomeStreamList(scenarioId),
  incomeStreamUpsert: (data: Record<string, unknown>): Promise<number> => window.electronAPI.incomeStreamUpsert(data),
  incomeStreamDelete: (id: number): Promise<void> => window.electronAPI.incomeStreamDelete(id),
  incomeStreamReorder: (ids: number[]): Promise<void> => window.electronAPI.incomeStreamReorder(ids),

  // Budget Items
  budgetItemList: (scenarioId: number): Promise<BudgetItem[]> => window.electronAPI.budgetItemList(scenarioId),
  budgetItemUpsert: (data: Record<string, unknown>): Promise<number> => window.electronAPI.budgetItemUpsert(data),
  budgetItemDelete: (id: number): Promise<void> => window.electronAPI.budgetItemDelete(id),
  budgetItemReorder: (ids: number[]): Promise<void> => window.electronAPI.budgetItemReorder(ids),

  // Stock Lots
  stockLotList: (scenarioId: number): Promise<StockLot[]> => window.electronAPI.stockLotList(scenarioId),
  stockLotUpsert: (data: Record<string, unknown>): Promise<number> => window.electronAPI.stockLotUpsert(data),
  stockLotDelete: (id: number): Promise<void> => window.electronAPI.stockLotDelete(id),
  stockLotReorder: (ids: number[]): Promise<void> => window.electronAPI.stockLotReorder(ids),

  // Simulation
  simulationRun: (scenarioId: number, engine: string, note: string | null): Promise<number> =>
    window.electronAPI.simulationRun(scenarioId, engine, note),
  simulationRuns: (scenarioId: number): Promise<SimulationRun[]> => window.electronAPI.simulationRuns(scenarioId),
  simulationTrials: (runId: number): Promise<TrialResult[]> => window.electronAPI.simulationTrials(runId),
  simulationSingleTrial: (scenarioId: number, engine: string): Promise<any> =>
    window.electronAPI.simulationSingleTrial(scenarioId, engine),
  onSimulationProgress: (callback: (progress: { completedTrials: number; totalTrials: number }) => void): (() => void) =>
    window.electronAPI.onSimulationProgress(callback),

  // App
  appReset: (): Promise<{ backupPath: string }> => window.electronAPI.appReset(),
  appImportJson: (): Promise<ImportJsonPreview | null> => window.electronAPI.appImportJson(),
  appImportJsonSave: (): Promise<{ scenarioId: number }> => window.electronAPI.appImportJsonSave(),

  // Export
  exportCsv: (runId: number): Promise<{ filePath: string } | null> => window.electronAPI.exportCsv(runId),
  exportPdf: (runId: number, mode: 'results-only' | 'full-report'): Promise<{ filePath: string } | null> =>
    window.electronAPI.exportPdf(runId, mode),
  simulationDeleteRun: (runId: number): Promise<void> => window.electronAPI.simulationDeleteRun(runId),
  onPrintRequest: (callback: (data: any) => void): (() => void) => window.electronAPI.onPrintRequest(callback),
  offPrintRequest: (callback: any): void => window.electronAPI.offPrintRequest(callback),
  doPrint: (): Promise<void> => window.electronAPI.doPrint(),
  logToPrint: (message: string): void => window.electronAPI.logToPrint(message),
};
