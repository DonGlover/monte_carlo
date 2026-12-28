import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { SimParams, Scenario } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import './SimulationAssumptions.css';

export function SimulationAssumptions() {
  const { state, selectScenario } = useScenario();
  const { validate, getError, getWarning } = useFieldValidation();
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

  // List of sim param keys that should be displayed/entered as percentages
  const percentFields: string[] = [
    'equity_mean', 'equity_stddev', 'bond_mean', 'bond_stddev',
    'inflation_mean', 'inflation_stddev', 'healthcare_inflation_rate',
    'ss_cola_effectiveness', 'effective_income_tax_rate',
    'spending_flexibility_pct', 'healthcare_premium_vs_cpi', 'cash_reserve_rate',
    'pre_retirement_equity_alloc', 'post_retirement_equity_alloc',
    'ss_taxable_fraction', 'pension_taxable_fraction', 'annuity_taxable_fraction',
    'capital_gains_rate', 'state_income_tax_rate', 'spending_phasedown_pct',
  ];

  /**
   * Core numeric-blur logic shared by plain and money-formatted inputs.
   * `raw` is the entered text (comma-stripped for money fields);
   * `writeDisplay` updates the input's visible text (used for the reset-on-
   * rejection paths). Returns true when the input was rejected and should
   * keep focus — callers never fabricate event objects; both call sites own
   * their real DOM element.
   */
  function applyNumValue(
    key: string,
    isAnnotated: boolean,
    raw: string,
    writeDisplay: (text: string) => void,
  ): boolean {
    const displayVal = raw === '' ? null : parseFloat(raw);

    // Explicitly reject NaN and Infinity
    if (displayVal !== null && !Number.isFinite(displayVal)) {
      const savedVal = getVal(key);
      if (savedVal != null && percentFields.includes(key)) {
        writeDisplay((parseFloat(savedVal as any) * 100).toFixed(2));
      } else if (savedVal != null) {
        writeDisplay(String(savedVal));
      } else {
        writeDisplay('');
      }
      validate(key, displayVal); // Trigger validation to show error
      return true;
    }

    // Validate on displayed value (for percentages, this is 0-100)
    // Returns false if hard limit violated (error), true if valid or just warning
    let isValid = true;
    if (displayVal !== null) {
      isValid = validate(key, displayVal);
    }

    // Only proceed with save if validation passed (no hard limit errors)
    if (!isValid) {
      // Reset input to saved value to show rejection
      const savedVal = getVal(key);
      if (savedVal != null && percentFields.includes(key)) {
        writeDisplay((parseFloat(savedVal as any) * 100).toFixed(2));
      } else if (savedVal != null) {
        writeDisplay(String(savedVal));
      }
      return true; // Hard limit error, don't save
    }

    // Convert to storage value
    let val = displayVal;
    if (percentFields.includes(key) && val != null) {
      val = val / 100;
    }
    const current = getVal(key);
    if (val !== current) {
      if (isAnnotated) {
        const existing = (params as any)[key];
        saveParam(key, { value: val, note: existing?.note ?? null });
      } else {
        saveParam(key, val);
      }
    }
    return false;
  }

  function numBlur(key: string, isAnnotated = false) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const rejected = applyNumValue(key, isAnnotated, e.target.value, text => {
        e.target.value = text;
      });
      // Auto-focus back to field so user can try again or exit
      if (rejected) setTimeout(() => e.target.focus(), 0);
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
    fields: Array<{ key: string; label: string; annotated?: boolean; type?: 'select'; options?: string[]; step?: string; width?: number; isMoney?: boolean }>;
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
        { key: 'healthcare_premium', label: 'Healthcare Spending', annotated: true, step: '0.01', isMoney: true },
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
        { key: 'starting_cash_reserve', label: 'Starting Cash Reserve', annotated: true, step: '1000', isMoney: true },
      ],
    },
    {
      title: 'Allocation & Withdrawal',
      fields: [
        { key: 'pre_retirement_equity_alloc', label: 'Pre-Retire Equity %', step: '0.01' },
        { key: 'post_retirement_equity_alloc', label: 'Post-Retire Equity %', step: '0.01' },
        { key: 'withdrawal_order', label: 'Withdrawal Order', width: 200 },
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
      title: 'Spending',
      fields: [
        { key: 'spending_start_year', label: 'Spending Start Year', step: '1' },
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
    <div className="sim-assumptions">
      <h3 className="sim-assumptions__heading">Simulation Assumptions</h3>
      <div className="sim-assumptions__row">
        <label className="sim-assumptions__label">Tax Engine</label>
        <select
          value={scenario.tax_engine_id}
          onChange={async e => {
            await api.scenarioUpdate(scenario!.id, { tax_engine_id: e.target.value });
            if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
          }}
          className="sim-assumptions__select-input"
        >
          <option value="flat_rate">Flat Rate</option>
        </select>
      </div>
      {sections.map(sec => (
        <div key={sec.title} className="sim-assumptions__section">
          <div className="sim-assumptions__sub-heading">{sec.title}</div>
          <div className="sim-assumptions__grid">
            {sec.fields.map(f => (
              <div key={`${scenario.id}-${f.key}`} className="sim-assumptions__field">
                <label className="sim-assumptions__field-label">{f.label}</label>
                {percentFields.includes(f.key) ? (
                  <div>
                    <span style={{ display: 'inline-flex', alignItems: 'center' }}>
                      <input
                        type="number"
                        defaultValue={(() => {
                          const v = getVal(f.key);
                          if (v == null) return '';
                          const threeDecimalFields = ['equity_mean', 'bond_mean', 'inflation_mean'];
                          const decimals = threeDecimalFields.includes(f.key) ? 3 : 2;
                          return (parseFloat(v as any) * 100).toFixed(decimals);
                        })()}
                        onBlur={(e) => {
                          numBlur(f.key, f.annotated)(e);
                        }}
                        className={`sim-assumptions__input sim-assumptions__input--w${f.width ?? 90}`}
                        step={f.step ? (parseFloat(f.step) * 100).toString() : undefined}
                      />
                      <span style={{ marginLeft: 4, fontWeight: 'bold', color: '#1976d2' }}>%</span>
                    </span>
                    {getError(f.key) && (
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
                        ❌ {getError(f.key)}
                      </div>
                    )}
                    {getWarning(f.key) && (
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
                        {getWarning(f.key)}
                      </div>
                    )}
                  </div>
                ) : f.isMoney ? (
                  <div>
                    <span className="sim-assumptions__input-wrap">
                      <span className="sim-assumptions__dollar">$</span>
                      <input
                        type="text"
                        defaultValue={
                          getVal(f.key) === null || getVal(f.key) === undefined
                            ? ''
                            : Number(getVal(f.key)).toLocaleString()
                        }
                        onBlur={e => {
                          const input = e.target;
                          const raw = input.value.replace(/,/g, '');
                          // If blank, treat as 0 for display
                          const normalized = raw === '' ? '0' : raw;
                          const rejected = applyNumValue(f.key, !!f.annotated, normalized, text => {
                            // Reset path: show the saved value, money-formatted
                            const n = parseFloat(text);
                            input.value = Number.isFinite(n) ? n.toLocaleString() : text;
                          });
                          if (rejected) {
                            setTimeout(() => input.focus(), 0);
                            return;
                          }
                          // Accepted: re-format with thousands separators
                          const val = parseFloat(normalized);
                          if (Number.isFinite(val)) input.value = val.toLocaleString();
                        }}
                        className={`sim-assumptions__input sim-assumptions__input--w${f.width ?? 90}`}
                        style={{ border: 'none', background: 'transparent', paddingLeft: 0 }}
                      />
                    </span>
                    {getError(f.key) && (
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
                        ❌ {getError(f.key)}
                      </div>
                    )}
                    {getWarning(f.key) && (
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
                        {getWarning(f.key)}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <input
                      type={f.key === 'withdrawal_order' || f.key === 'inflation_source_historical' ? 'text' : 'number'}
                      defaultValue={(getVal(f.key) as string | number) ?? ''}
                      onBlur={
                        f.key === 'withdrawal_order' || f.key === 'inflation_source_historical'
                          ? strBlur(f.key)
                          : numBlur(f.key, f.annotated)
                      }
                      className={`sim-assumptions__input sim-assumptions__input--w${f.width ?? 90}`}
                      step={f.step}
                    />
                    {!['withdrawal_order', 'inflation_source_historical'].includes(f.key) && getError(f.key) && (
                      <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
                        {getError(f.key)}
                      </div>
                    )}
                    {!['withdrawal_order', 'inflation_source_historical'].includes(f.key) && getWarning(f.key) && (
                      <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
                        {getWarning(f.key)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
