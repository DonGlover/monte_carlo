import { useScenario } from '../../context/ScenarioContext';
import { VestedLotsTable } from '../stocks/VestedLotsTable';
import { UnvestedScheduleTable } from '../stocks/UnvestedScheduleTable';
import './StocksTab.css';

export function StocksTab() {
  const { state } = useScenario();
  const scenario = state.activeScenario;
  if (!scenario) return null;

  const lots = scenario.stockLots ?? [];
  const vested = lots.filter(l => l.lot_type === 'vested');
  const unvested = lots.filter(l => l.lot_type === 'unvested');

  return (
    <div className="stocks-tab">
      <VestedLotsTable lots={vested} scenarioId={scenario.id} />
      <UnvestedScheduleTable lots={unvested} scenarioId={scenario.id} />
    </div>
  );
}
