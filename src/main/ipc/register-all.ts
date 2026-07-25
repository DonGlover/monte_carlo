import { registerScenarioHandlers } from './scenario-handlers';
import { registerPersonHandlers } from './person-handlers';
import { registerAccountHandlers } from './account-handlers';
import { registerIncomeStreamHandlers } from './income-stream-handlers';
import { registerBudgetItemHandlers } from './budget-item-handlers';
import { registerStockLotHandlers } from './stock-lot-handlers';
import { registerSimulationHandlers } from './simulation-handlers';
import { registerAppHandlers } from './app-handlers';
import { registerExportHandlers } from './export-handlers';
import { BrowserWindow } from 'electron';

export function registerAllHandlers(mainWindow: BrowserWindow, dbPath: string): void {
  registerScenarioHandlers();
  registerPersonHandlers();
  registerAccountHandlers();
  registerIncomeStreamHandlers();
  registerBudgetItemHandlers();
  registerStockLotHandlers();
  registerSimulationHandlers();
  registerAppHandlers(dbPath);
  registerExportHandlers();
}
