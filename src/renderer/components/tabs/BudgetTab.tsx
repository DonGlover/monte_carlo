import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import { BudgetCategorySection } from '../budget/BudgetCategory';
import type { BudgetCategory } from '../../types/models';

const CATEGORIES: BudgetCategory[] = ['essentials', 'healthcare', 'discretionary', 'giving'];
const TIER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'targeted', label: 'Targeted' },
  { value: 'fallback', label: 'Fallback' },
  { value: 'lean', label: 'Lean' },
];

export function BudgetTab() {
  const { state, selectScenario } = useScenario();
  const scenario = state.activeScenario;
  if (!scenario) return null;

  const items = scenario.budgetItems ?? [];

  async function setTier(tier: string) {
    await api.scenarioUpdate(scenario!.id, { active_budget_tier: tier });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  const grandTotals = {
    targeted: items.reduce((s, i) => s + i.amount_targeted, 0),
    fallback: items.reduce((s, i) => s + i.amount_fallback, 0),
    lean: items.reduce((s, i) => s + i.amount_lean, 0),
  };

  const activeTier = scenario.active_budget_tier as 'targeted' | 'fallback' | 'lean';
  const activeTierTotal = grandTotals[activeTier] ?? 0;
  const anyTierHasValues = grandTotals.targeted > 0 || grandTotals.fallback > 0 || grandTotals.lean > 0;
  const showZeroWarning = activeTierTotal === 0 && anyTierHasValues;

  return (
    <div style={{ padding: 24, maxWidth: 800 }}>
      {showZeroWarning && (
        <div style={styles.warningBanner}>
          ⚠ Active tier "{TIER_OPTIONS.find(t => t.value === activeTier)?.label}" has $0 total.
          The simulation will use $0 base spending.
        </div>
      )}
      <div style={styles.controls}>
        <div style={styles.tierGroup}>
          <span style={styles.controlLabel}>Active Tier:</span>
          {TIER_OPTIONS.map(t => (
            <button
              key={t.value}
              style={{
                ...styles.tierBtn,
                ...(scenario.active_budget_tier === t.value ? styles.tierActive : {}),
              }}
              onClick={() => setTier(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>

      </div>

      {CATEGORIES.map(cat => (
        <BudgetCategorySection
          key={cat}
          category={cat}
          items={items.filter(i => i.category === cat)}
          scenarioId={scenario.id}
        />
      ))}

      <div style={styles.grandTotal}>
        <span style={styles.grandLabel}>Total / Month</span>
        <span style={styles.grandNum}>{Math.round(grandTotals.targeted).toLocaleString()}</span>
        <span style={styles.grandNum}>{Math.round(grandTotals.fallback).toLocaleString()}</span>
        <span style={styles.grandNum}>{Math.round(grandTotals.lean).toLocaleString()}</span>
      </div>
      <div style={styles.annualTotal}>
        <span style={styles.annualLabel}>Annual Total</span>
        <span style={styles.annualNum}>{Math.round(grandTotals.targeted * 12).toLocaleString()}</span>
        <span style={styles.annualNum}>{Math.round(grandTotals.fallback * 12).toLocaleString()}</span>
        <span style={styles.annualNum}>{Math.round(grandTotals.lean * 12).toLocaleString()}</span>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  warningBanner: {
    background: '#fff3cd', border: '1px solid #ffc107', borderRadius: 4,
    padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#856404',
  },
  controls: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  tierGroup: { display: 'flex', alignItems: 'center', gap: 4 },
  controlLabel: { fontSize: 13, fontWeight: 500, color: '#555', marginRight: 8 },
  tierBtn: {
    padding: '5px 14px', fontSize: 12, border: '1px solid #ccc', background: '#fff',
    cursor: 'pointer', color: '#555',
  },
  tierActive: {
    background: '#4285f4', color: '#fff', borderColor: '#4285f4', fontWeight: 600,
  },
  grandTotal: {
    display: 'flex', gap: 12, padding: '12px 4px', borderTop: '2px solid #333',
    marginTop: 8, alignItems: 'center',
  },
  grandLabel: { flex: 1, fontSize: 14, fontWeight: 700, color: '#333' },
  grandNum: { width: 90, textAlign: 'right', fontSize: 14, fontWeight: 700, color: '#333' },
  annualTotal: {
    display: 'flex', gap: 12, padding: '6px 4px',
    marginTop: 2, alignItems: 'center',
  },
  annualLabel: { flex: 1, fontSize: 12, color: '#888', fontStyle: 'italic' },
  annualNum: { width: 90, textAlign: 'right', fontSize: 12, color: '#888', fontStyle: 'italic' },
};
