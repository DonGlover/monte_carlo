import { useCallback } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { SimParams, Annotated } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import { TweakableField } from './TweakableField';
import './QuickInputsPanel.css';

/**
 * Quick Inputs panel on the Results tab (spec 4.2).
 * Shows ~15 annotated sim_params fields grouped into 4 sections.
 * Changes persist immediately so the next Run uses the updated values.
 */
export function QuickInputsPanel() {
  const { state, selectScenario } = useScenario();
  const { validate, getError, getWarning } = useFieldValidation();
  const scenario = state.activeScenario;

  const saveParams = useCallback(async (updated: SimParams) => {
    if (!scenario) return;
    await api.scenarioUpdate(scenario.id, { sim_params: JSON.stringify(updated) });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }, [scenario, state.activeScenarioId, selectScenario]);

  const saveScenarioField = useCallback(async (field: Record<string, unknown>) => {
    if (!scenario) return;
    await api.scenarioUpdate(scenario.id, field);
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }, [scenario, state.activeScenarioId, selectScenario]);

  if (!scenario) return null;

  const params: SimParams = typeof scenario.sim_params === 'string'
    ? JSON.parse(scenario.sim_params)
    : (scenario.sim_params as unknown as SimParams);

  function getAnnotated<T>(key: keyof SimParams): Annotated<T> {
    const v = params[key] as Annotated<T>;
    return v ?? { value: null as unknown as T, note: null };
  }

  function updateAnnotatedValue(key: keyof SimParams, value: number | boolean) {
    const existing = getAnnotated(key);
    saveParams({ ...params, [key]: { value, note: existing.note } });
  }

  function updateAnnotatedNote(key: keyof SimParams, note: string | null) {
    const existing = getAnnotated(key);
    saveParams({ ...params, [key]: { value: existing.value, note } });
  }

  // List of sim param keys that should be displayed/entered as percentages
  const percentFields: (keyof SimParams)[] = [
    'equity_mean', 'equity_stddev', 'bond_mean', 'bond_stddev',
    'inflation_mean', 'inflation_stddev', 'healthcare_inflation_rate',
    'ss_cola_effectiveness', 'effective_income_tax_rate',
    'spending_flexibility_pct', 'survivor_spending_drop',
    'healthcare_premium_vs_cpi', 'cash_reserve_rate',
  ];

  function numInput(
    key: keyof SimParams,
    step = '0.01',
    width = 90,
  ) {
    const ann = getAnnotated<number>(key);
    const isPercent = percentFields.includes(key);
    // Show as percent (2.5 for .025), limit to 3 decimal places for certain fields
    let displayValue: string | number = ann.value != null && isPercent ? (ann.value * 100) : ann.value ?? '';
    const threeDecimalFields: (keyof SimParams)[] = ['equity_mean', 'bond_mean', 'inflation_mean'];
    if (isPercent && ann.value != null) {
      if (threeDecimalFields.includes(key)) {
        displayValue = (ann.value * 100).toFixed(3);
      } else {
        displayValue = (ann.value * 100).toFixed(2);
      }
    }
    // Step as percent if needed
    const percentStep = isPercent ? (parseFloat(step) * 100).toString() : step;
    return (
      <div className="quick-inputs__input-wrap">
        <span style={{ display: 'inline-flex', alignItems: 'center' }}>
          <input
            type="number"
            defaultValue={displayValue}
            step={percentStep}
            className={`quick-inputs__input quick-inputs__input--w${width}`}
            onBlur={e => {
              let displayVal = parseFloat(e.target.value);

              // Explicitly reject NaN and Infinity
              if (isNaN(displayVal) || !isFinite(displayVal)) {
                // Reset to saved value
                if (isPercent && ann.value != null) {
                  e.target.value = (ann.value * 100).toFixed(2);
                } else if (ann.value != null) {
                  e.target.value = String(ann.value);
                } else {
                  e.target.value = '';
                }
                // Trigger validation to show error
                validate(key as string, displayVal);
                setTimeout(() => e.target.focus(), 0);
                return;
              }

              if (!isNaN(displayVal)) {
                // Validate on display value (for percentages, this is 0-100)
                const isValid = validate(key as string, displayVal);
                if (!isValid) {
                  // Reset to saved value on validation error
                  if (isPercent && ann.value != null) {
                    e.target.value = (ann.value * 100).toFixed(2);
                  } else if (ann.value != null) {
                    e.target.value = String(ann.value);
                  }
                  // Auto-focus back to field so user can try again or exit
                  setTimeout(() => e.target.focus(), 0);
                  return;
                }

                let val = displayVal;
                if (isPercent) val = val / 100;
                if (val !== ann.value) {
                  updateAnnotatedValue(key, val);
                }
              }
            }}
            onFocus={() => {
              // Clear error/warning when refocusing - user is deliberating or trying again
              // This provides clearer UX: focus on the field = fresh slate
            }}
          />
          {isPercent && <span className="quick-inputs__percent">%</span>}
        </span>
        {getError(key as string) && (
          <div style={{
            color: '#dc3545',
            fontSize: '11px',
            marginTop: '2px',
            fontWeight: 'bold',
            backgroundColor: '#ffe0e0',
            padding: '4px 6px',
            borderRadius: '3px',
            border: '1px solid #dc3545'
          }}>
            ❌ {getError(key as string)}
          </div>
        )}
        {getWarning(key as string) && (
          <div style={{
            color: '#ff9800',
            fontSize: '11px',
            marginTop: '2px',
            fontWeight: 'bold',
            backgroundColor: '#fff5e6',
            padding: '4px 6px',
            borderRadius: '3px',
            border: '1px solid #ff9800'
          }}>
            {getWarning(key as string)}
          </div>
        )}
      </div>
    );
  }

  function boolSelect(key: keyof SimParams) {
    const ann = getAnnotated<boolean>(key);
    return (
      <select
        defaultValue={ann.value ? 'true' : 'false'}
        className="quick-inputs__input quick-inputs__input--w80"
        onChange={e => updateAnnotatedValue(key, e.target.value === 'true')}
      >
        <option value="true">Yes</option>
        <option value="false">No</option>
      </select>
    );
  }

  const tierOptions: Array<{ value: string; label: string }> = [
    { value: 'targeted', label: 'Targeted' },
    { value: 'fallback', label: 'Fallback' },
    { value: 'lean', label: 'Lean' },
  ];

  return (
    <div className="quick-inputs">
      <h3 className="quick-inputs__title">Quick Inputs</h3>
      <p className="quick-inputs__hint">Changes apply to the next simulation run. Click ℹ to add a justification note.</p>

      {/* Market Returns */}
      <Section title="Market Returns">
        <TweakableField
          label="Equity Mean"
          note={getAnnotated<number>('equity_mean').note}
          onNoteChange={n => updateAnnotatedNote('equity_mean', n)}
        >
          {numInput('equity_mean', '0.001')}
        </TweakableField>
        <TweakableField
          label="Equity Std Dev"
          note={getAnnotated<number>('equity_stddev').note}
          onNoteChange={n => updateAnnotatedNote('equity_stddev', n)}
        >
          {numInput('equity_stddev', '0.001')}
        </TweakableField>
        <TweakableField
          label="Bond Mean"
          note={getAnnotated<number>('bond_mean').note}
          onNoteChange={n => updateAnnotatedNote('bond_mean', n)}
        >
          {numInput('bond_mean', '0.001')}
        </TweakableField>
        <TweakableField
          label="Bond Std Dev"
          note={getAnnotated<number>('bond_stddev').note}
          onNoteChange={n => updateAnnotatedNote('bond_stddev', n)}
        >
          {numInput('bond_stddev', '0.001')}
        </TweakableField>
      </Section>

      {/* Inflation */}
      <Section title="Inflation">
        <TweakableField
          label="Inflation Mean"
          note={getAnnotated<number>('inflation_mean').note}
          onNoteChange={n => updateAnnotatedNote('inflation_mean', n)}
        >
          {numInput('inflation_mean', '0.001')}
        </TweakableField>
        <TweakableField
          label="Inflation Std Dev"
          note={getAnnotated<number>('inflation_stddev').note}
          onNoteChange={n => updateAnnotatedNote('inflation_stddev', n)}
        >
          {numInput('inflation_stddev', '0.001')}
        </TweakableField>
        <TweakableField
          label="Healthcare Inflation"
          note={getAnnotated<number>('healthcare_inflation_rate').note}
          onNoteChange={n => updateAnnotatedNote('healthcare_inflation_rate', n)}
        >
          {numInput('healthcare_inflation_rate', '0.001')}
        </TweakableField>
        <TweakableField
          label="SS COLA Effectiveness"
          note={getAnnotated<number>('ss_cola_effectiveness').note}
          onNoteChange={n => updateAnnotatedNote('ss_cola_effectiveness', n)}
        >
          {numInput('ss_cola_effectiveness', '0.01')}
        </TweakableField>
      </Section>

      {/* Tax & Spending */}
      <Section title="Tax & Spending">
        <TweakableField
          label="Effective Tax Rate"
          note={getAnnotated<number>('effective_income_tax_rate').note}
          onNoteChange={n => updateAnnotatedNote('effective_income_tax_rate', n)}
        >
          {numInput('effective_income_tax_rate', '0.01')}
        </TweakableField>
        <TweakableField
          label="Spending Flexibility"
          note={getAnnotated<number>('spending_flexibility_pct').note}
          onNoteChange={n => updateAnnotatedNote('spending_flexibility_pct', n)}
        >
          {numInput('spending_flexibility_pct', '0.01')}
        </TweakableField>
        <TweakableField
          label="Survivor Spending Drop"
          note={getAnnotated<number>('survivor_spending_drop').note}
          onNoteChange={n => updateAnnotatedNote('survivor_spending_drop', n)}
        >
          {numInput('survivor_spending_drop', '0.01')}
        </TweakableField>
        <TweakableField
          label="Healthcare vs CPI"
          note={getAnnotated<number>('healthcare_premium_vs_cpi').note}
          onNoteChange={n => updateAnnotatedNote('healthcare_premium_vs_cpi', n)}
        >
          {numInput('healthcare_premium_vs_cpi', '0.001')}
        </TweakableField>
        <TweakableField
          label="Cash Reserve Enabled"
          note={getAnnotated<boolean>('cash_reserve_enabled').note}
          onNoteChange={n => updateAnnotatedNote('cash_reserve_enabled', n)}
        >
          {boolSelect('cash_reserve_enabled')}
        </TweakableField>
        <TweakableField
          label="Cash Reserve Rate"
          note={getAnnotated<number>('cash_reserve_rate').note}
          onNoteChange={n => updateAnnotatedNote('cash_reserve_rate', n)}
        >
          {numInput('cash_reserve_rate', '0.01')}
        </TweakableField>
        <TweakableField
          label="Starting Cash Reserve"
          note={getAnnotated<number>('starting_cash_reserve').note}
          onNoteChange={n => updateAnnotatedNote('starting_cash_reserve', n)}
        >
          {numInput('starting_cash_reserve', '1000', 110)}
        </TweakableField>
      </Section>

      {/* Budget Scenario */}
      <Section title="Budget Scenario">
        <div className="quick-inputs__tier-field">
          <span className="quick-inputs__tier-label">Active Tier</span>
          <div className="quick-inputs__tier-btns">
            {tierOptions.map(opt => (
              <button
                key={opt.value}
                className={`quick-inputs__tier-btn${scenario.active_budget_tier === opt.value ? ' quick-inputs__tier-btn--active' : ''}`}
                onClick={() => saveScenarioField({ active_budget_tier: opt.value })}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="quick-inputs__section">
      <div className="quick-inputs__section-heading">{title}</div>
      <div className="quick-inputs__section-grid">{children}</div>
    </div>
  );
}
