import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { SimParams, Scenario } from '../../types/models';

export function SimulationAssumptions() {
  const { state, selectScenario } = useScenario();
  const scenario = state.activeScenario;
  if (!scenario) return null;

  const params: SimParams = typeof scenario.sim_params === 'string'
    ? JSON.parse(scenario.sim_params) : scenario.sim_params;

  async function saveParam(key: string, value: unknown) {
    const updated = { ...params, [key]: value };
    await api.scenarioUpdate(scenario!.id, { sim_params: JSON.stringify(updated) });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  function getVal(key: string): unknown {
    const v = (params as any)[key];
    if (v && typeof v === 'object' && 'value' in v) return v.value;
    return v;
  }

  function numBlur(key: string, isAnnotated = false) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      const val = raw === '' ? null : parseFloat(raw);
      const current = getVal(key);
      if (val !== current) {
        if (isAnnotated) {
          const existing = (params as any)[key];
          saveParam(key, { value: val, note: existing?.note ?? null });
        } else {
          saveParam(key, val);
        }
      }
    };
  }

  function strBlur(key: string) {
    return (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => {
      const val = e.target.value;
      if (val !== getVal(key)) saveParam(key, val);
    };
  }

  const sections: Array<{
    title: string;
    fields: Array<{ key: string; label: string; annotated?: boolean; type?: 'select'; options?: string[]; step?: string; width?: number }>;
  }> = [
    {
      title: 'Market Returns',
      fields: [
        { key: 'equity_mean', label: 'Equity Mean', annotated: true, step: '0.001' },
        { key: 'equity_stddev', label: 'Equity Std Dev', annotated: true, step: '0.001' },
        { key: 'bond_mean', label: 'Bond Mean', annotated: true, step: '0.001' },
        { key: 'bond_stddev', label: 'Bond Std Dev', annotated: true, step: '0.001' },
      ],
    },
    {
      title: 'Inflation',
      fields: [
        { key: 'inflation_mean', label: 'Inflation Mean', annotated: true, step: '0.001' },
        { key: 'inflation_stddev', label: 'Inflation Std Dev', annotated: true, step: '0.001' },
        { key: 'healthcare_inflation_rate', label: 'Healthcare Inflation', annotated: true, step: '0.001' },
        { key: 'healthcare_premium', label: 'Healthcare Premium', annotated: true, step: '0.001' },
        { key: 'ss_cola_effectiveness', label: 'SS COLA Effectiveness', annotated: true, step: '0.01' },
      ],
    },
    {
      title: 'Tax & Spending',
      fields: [
        { key: 'effective_income_tax_rate', label: 'Effective Tax Rate', annotated: true, step: '0.01' },
        { key: 'spending_flexibility_pct', label: 'Spending Flexibility %', annotated: true, step: '0.01' },
        { key: 'healthcare_premium_vs_cpi', label: 'Healthcare vs CPI', annotated: true, step: '0.001' },
        { key: 'cash_reserve_rate', label: 'Cash Reserve Rate', annotated: true, step: '0.01' },
        { key: 'starting_cash_reserve', label: 'Starting Cash Reserve', annotated: true, step: '1000' },
      ],
    },
    {
      title: 'Allocation & Withdrawal',
      fields: [
        { key: 'pre_retirement_equity_alloc', label: 'Pre-Retire Equity %', step: '0.01' },
        { key: 'post_retirement_equity_alloc', label: 'Post-Retire Equity %', step: '0.01' },
        { key: 'withdrawal_order', label: 'Withdrawal Order', width: 200 },
        { key: 'rmd_start_age', label: 'RMD Start Age', step: '1' },
        { key: 'standard_deduction', label: 'Standard Deduction', step: '100', width: 100 },
      ],
    },
    {
      title: 'Tax Fractions',
      fields: [
        { key: 'ss_taxable_fraction', label: 'SS Taxable Fraction', step: '0.01' },
        { key: 'pension_taxable_fraction', label: 'Pension Taxable Fraction', step: '0.01' },
        { key: 'annuity_taxable_fraction', label: 'Annuity Taxable Fraction', step: '0.01' },
        { key: 'capital_gains_rate', label: 'Capital Gains Rate', step: '0.01' },
        { key: 'state_income_tax_rate', label: 'State Tax Rate', step: '0.01' },
      ],
    },
    {
      title: 'Spending Phase-Down',
      fields: [
        { key: 'spending_phasedown_year', label: 'Phase-Down Year', step: '1' },
        { key: 'spending_phasedown_pct', label: 'Phase-Down %', step: '0.01' },
      ],
    },
    {
      title: 'Simulation Settings',
      fields: [
        { key: 'trial_count', label: 'Trial Count', step: '100' },
        { key: 'bootstrap_block_length', label: 'Block Length', step: '1' },
        { key: 'random_seed', label: 'Random Seed', step: '1' },
        { key: 'inflation_source_historical', label: 'Hist. Inflation Source', width: 120 },
      ],
    },
  ];

  return (
    <div style={styles.section}>
      <h3 style={styles.heading}>Simulation Assumptions</h3>
      <div style={styles.row}>
        <label style={styles.label}>Tax Engine</label>
        <select
          value={scenario.tax_engine_id}
          onChange={async e => {
            await api.scenarioUpdate(scenario!.id, { tax_engine_id: e.target.value });
            if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
          }}
          style={styles.selectInput}
        >
          <option value="flat_rate">Flat Rate</option>
        </select>
      </div>
      {sections.map(sec => (
        <div key={sec.title} style={{ marginBottom: 16 }}>
          <div style={styles.subHeading}>{sec.title}</div>
          <div style={styles.grid}>
            {sec.fields.map(f => (
              <div key={f.key} style={styles.field}>
                <label style={styles.fieldLabel}>{f.label}</label>
                <input
                  type={f.key === 'withdrawal_order' || f.key === 'inflation_source_historical' ? 'text' : 'number'}
                  defaultValue={(getVal(f.key) as string | number) ?? ''}
                  onBlur={
                    f.key === 'withdrawal_order' || f.key === 'inflation_source_historical'
                      ? strBlur(f.key)
                      : numBlur(f.key, f.annotated)
                  }
                  style={{ ...styles.input, width: f.width ?? 90 }}
                  step={f.step}
                />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  section: { marginBottom: 24 },
  heading: { fontSize: 16, fontWeight: 600, marginBottom: 12, color: '#1a1a2e' },
  subHeading: { fontSize: 12, fontWeight: 600, color: '#888', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 },
  row: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 },
  label: { width: 120, fontSize: 13, fontWeight: 500, color: '#555' },
  selectInput: { fontSize: 13, padding: '5px 8px', border: '1px solid #ccc', borderRadius: 4 },
  grid: { display: 'flex', flexWrap: 'wrap', gap: '6px 20px' },
  field: { display: 'flex', flexDirection: 'column', gap: 2 },
  fieldLabel: { fontSize: 11, fontWeight: 500, color: '#777' },
  input: {
    padding: '5px 8px', fontSize: 13, border: '1px solid #ccc',
    borderRadius: 4, outline: 'none',
  },
};
