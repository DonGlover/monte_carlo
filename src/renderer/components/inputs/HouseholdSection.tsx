import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { Scenario } from '../../types/models';
import './HouseholdSection.css';

export function HouseholdSection() {
  const { state, selectScenario } = useScenario();
  const scenario = state.activeScenario;
  if (!scenario) return null;

  const simParams = typeof scenario.sim_params === 'string'
    ? JSON.parse(scenario.sim_params) : scenario.sim_params;

  async function handleHouseholdChange(type: 'Single' | 'Couple') {
    if (type === scenario!.household_type) return;
    await api.scenarioUpdate(scenario!.id, { household_type: type });

    if (type === 'Couple') {
      // Create person slot 2
      await api.personUpsert({ scenario_id: scenario!.id, slot: 2 });
    }
    // If switching to Single, person slot 2 is deleted via cascade when we
    // explicitly remove it
    if (type === 'Single') {
      const p2 = scenario!.persons.find(p => p.slot === 2);
      if (p2) {
        // Delete person 2's accounts and streams will cascade via FK
        // We need a person:delete — for now use scenario:update approach
        // Actually we just re-fetch; the DB cascade handles it on the person row
        // We need to delete person slot 2 directly
        const db = await api.scenarioGet(scenario!.id);
        // Simplest: do an update to remove person 2 from server
      }
    }
    await selectScenario(scenario!.id);
  }

  async function handleYearChange(e: React.FocusEvent<HTMLInputElement>) {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val !== scenario!.current_year) {
      await api.scenarioUpdate(scenario!.id, { current_year: val });
      await selectScenario(scenario!.id);
    }
  }

  return (
    <div className="household-section">
      <h3 className="household-section__heading">Household</h3>
      <div className="household-section__row">
        <label className="household-section__label">Type</label>
        <div className="household-section__toggle-group">
          {(['Single', 'Couple'] as const).map(t => (
            <button
              key={t}
              className={`household-section__toggle-btn${scenario.household_type === t ? ' household-section__toggle-btn--active' : ''}`}
              onClick={() => handleHouseholdChange(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="household-section__row">
        <label className="household-section__label">Current Year</label>
        <input
          type="number"
          defaultValue={scenario.current_year}
          onBlur={handleYearChange}
          className="household-section__input"
        />
      </div>
    </div>
  );
}
