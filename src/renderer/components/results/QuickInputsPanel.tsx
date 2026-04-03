import { useCallback } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { SimParams, Annotated } from '../../types/models';
import { TweakableField } from './TweakableField';

/**
 * Quick Inputs panel on the Results tab (spec 4.2).
 * Shows ~15 annotated sim_params fields grouped into 4 sections.
 * Changes persist immediately so the next Run uses the updated values.
 */
export function QuickInputsPanel() {
  const { state, selectScenario } = useScenario();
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

  function numInput(
    key: keyof SimParams,
    step = '0.01',
    width = 90,
  ) {
    const ann = getAnnotated<number>(key);
    return (
      <input
        type="number"
        defaultValue={ann.value ?? ''}
        step={step}
        style={{ ...inputStyle, width }}
        onBlur={e => {
          const val = parseFloat(e.target.value);
          if (!isNaN(val) && val !== ann.value) {
            updateAnnotatedValue(key, val);
          }
        }}
      />
    );
  }

  function boolSelect(key: keyof SimParams) {
    const ann = getAnnotated<boolean>(key);
    return (
      <select
        defaultValue={ann.value ? 'true' : 'false'}
        style={{ ...inputStyle, width: 80 }}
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
    <div style={styles.panel}>
      <h3 style={styles.panelTitle}>Quick Inputs</h3>
      <p style={styles.hint}>Changes apply to the next simulation run. Click ℹ to add a justification note.</p>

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
        <div style={styles.tierField}>
          <span style={styles.tierLabel}>Active Tier</span>
          <div style={styles.tierBtns}>
            {tierOptions.map(opt => (
              <button
                key={opt.value}
                style={{
                  ...styles.tierBtn,
                  ...(scenario.active_budget_tier === opt.value ? styles.tierBtnActive : {}),
                }}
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
    <div style={{ marginBottom: 20 }}>
      <div style={sectionHeadingStyle}>{title}</div>
      <div style={sectionGridStyle}>{children}</div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  padding: '5px 8px',
  fontSize: 13,
  border: '1px solid #ccc',
  borderRadius: 4,
  outline: 'none',
};

const sectionHeadingStyle: React.CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  color: '#888',
  textTransform: 'uppercase',
  letterSpacing: '0.06em',
  marginBottom: 8,
};

const sectionGridStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: '10px 20px',
};

const styles: Record<string, React.CSSProperties> = {
  panel: {
    background: '#fafafa',
    border: '1px solid #e0e0e0',
    borderRadius: 8,
    padding: '18px 20px',
    marginBottom: 24,
  },
  panelTitle: {
    margin: '0 0 4px',
    fontSize: 15,
    fontWeight: 600,
    color: '#1a1a2e',
  },
  hint: {
    margin: '0 0 16px',
    fontSize: 12,
    color: '#888',
  },
  tierField: {
    display: 'flex',
    alignItems: 'center',
    gap: 12,
  },
  tierLabel: {
    fontSize: 11,
    fontWeight: 500,
    color: '#777',
    minWidth: 70,
  },
  tierBtns: {
    display: 'flex',
    gap: 6,
  },
  tierBtn: {
    padding: '5px 14px',
    fontSize: 12,
    fontWeight: 500,
    border: '1px solid #ccc',
    borderRadius: 14,
    background: '#fff',
    cursor: 'pointer',
    color: '#555',
    transition: 'all 0.15s',
  },
  tierBtnActive: {
    background: '#4285f4',
    borderColor: '#4285f4',
    color: '#fff',
    fontWeight: 600,
  },
};
