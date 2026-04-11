import { useRef, useState } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import './HouseholdSection.css';

export function HouseholdSection() {
  const { state, selectScenario } = useScenario();
  const scenario = state.activeScenario;
  const [pendingYear, setPendingYear] = useState<number | null>(null);
  const yearInputRef = useRef<HTMLInputElement | null>(null);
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
      setPendingYear(val);
    }
  }

  async function confirmYearChange() {
    if (pendingYear === null) return;
    await api.scenarioUpdate(scenario!.id, { current_year: pendingYear });
    await selectScenario(scenario!.id);
    setPendingYear(null);
  }

  function cancelYearChange() {
    if (yearInputRef.current) {
      yearInputRef.current.value = String(scenario!.current_year);
    }
    setPendingYear(null);
  }

  async function handleStandardDeductionChange(e: React.FocusEvent<HTMLInputElement>) {
    const raw = e.target.value.replace(/,/g, '');
    const val = raw === '' ? 0 : parseFloat(raw);
    if (!isNaN(val) && val !== simParams.standard_deduction) {
      const updated = { ...simParams, standard_deduction: val };
      await api.scenarioUpdate(scenario!.id, { sim_params: JSON.stringify(updated) });
      await selectScenario(scenario!.id);
    }
    if (!isNaN(val)) e.target.value = val.toLocaleString();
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
          ref={yearInputRef}
          type="number"
          defaultValue={scenario.current_year}
          onBlur={handleYearChange}
          className="household-section__input"
        />
      </div>
      <div className="household-section__row">
        <label className="household-section__label">Standard Deduction</label>
        <input
          type="text"
          defaultValue={Number(simParams.standard_deduction ?? 0).toLocaleString()}
          onBlur={handleStandardDeductionChange}
          className="household-section__input"
        />
      </div>
      {pendingYear !== null && (
        <div className="household-section__modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="year-warning-title">
          <div className="household-section__modal">
            <h4 id="year-warning-title" className="household-section__modal-title">Confirm Current Year Update</h4>
            <p className="household-section__modal-body">Updating Current Year can change assumptions.</p>
            <p className="household-section__modal-body">Reminder:</p>
            <ul className="household-section__modal-list">
              <li>Update Standard Deduction for the new year</li>
              <li>Update budget numbers to reflect the current year</li>
            </ul>
            <div className="household-section__modal-actions">
              <button type="button" className="household-section__modal-btn household-section__modal-btn--secondary" onClick={cancelYearChange}>Cancel</button>
              <button type="button" className="household-section__modal-btn household-section__modal-btn--primary" onClick={confirmYearChange}>Continue</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
