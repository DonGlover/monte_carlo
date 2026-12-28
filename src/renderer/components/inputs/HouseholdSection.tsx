import { useRef, useState } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import './HouseholdSection.css';

export function HouseholdSection() {
  const { state, selectScenario } = useScenario();
  const scenario = state.activeScenario;
  const [pendingYear, setPendingYear] = useState<number | null>(null);
  const [pendingHouseholdType, setPendingHouseholdType] = useState<'Single' | 'Couple' | null>(null);
  const yearInputRef = useRef<HTMLInputElement | null>(null);
  if (!scenario) return null;

  const simParams = typeof scenario.sim_params === 'string'
    ? JSON.parse(scenario.sim_params) : scenario.sim_params;

  async function handleHouseholdChange(type: 'Single' | 'Couple') {
    if (type === scenario!.household_type) return;
    if (type === 'Single') {
      // Switching to Single permanently deletes person slot 2 (their accounts
      // and income streams cascade via FK). Confirm before doing anything.
      setPendingHouseholdType('Single');
      return;
    }
    await applyHouseholdChange(type);
  }

  async function applyHouseholdChange(type: 'Single' | 'Couple') {
    if (type === 'Couple') {
      // Create person slot 2
      await api.scenarioUpdate(scenario!.id, { household_type: type });
      await api.personUpsert({ scenario_id: scenario!.id, slot: 2 });
    } else {
      // Delete person 2 first; their accounts and income streams cascade.
      // Then flip the household type (a single-row update, the least likely
      // step to fail).
      await api.personDelete(scenario!.id, 2);
      await api.scenarioUpdate(scenario!.id, { household_type: type });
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
      {pendingHouseholdType !== null && (
        <div className="household-section__modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="household-warning-title">
          <div className="household-section__modal">
            <h4 id="household-warning-title" className="household-section__modal-title">Switch to Single?</h4>
            <p className="household-section__modal-body">
              This permanently deletes the second person and all of their accounts and income streams.
            </p>
            <div className="household-section__modal-actions">
              <button type="button" className="household-section__modal-btn household-section__modal-btn--secondary" onClick={() => setPendingHouseholdType(null)}>Cancel</button>
              <button
                type="button"
                className="household-section__modal-btn household-section__modal-btn--primary"
                onClick={() => {
                  const target = pendingHouseholdType;
                  setPendingHouseholdType(null);
                  if (target) applyHouseholdChange(target);
                }}
              >
                Delete &amp; Switch
              </button>
            </div>
          </div>
        </div>
      )}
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
