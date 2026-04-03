import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import { BudgetCategorySection } from '../budget/BudgetCategory';
import type { BudgetCategory } from '../../types/models';
import './BudgetTab.css';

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
    <div className="budget-tab">
      {showZeroWarning && (
        <div className="budget-tab__warning-banner">
          ⚠ Active tier "{TIER_OPTIONS.find(t => t.value === activeTier)?.label}" has $0 total.
          The simulation will use $0 base spending.
        </div>
      )}
      <div className="budget-tab__controls">
        <div className="budget-tab__tier-group">
          <span className="budget-tab__control-label">Active Tier:</span>
          {TIER_OPTIONS.map(t => (
            <button
              key={t.value}
              className={`budget-tab__tier-btn${scenario.active_budget_tier === t.value ? ' budget-tab__tier-btn--active' : ''}`}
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

      <div className="budget-tab__grand-total">
        <span className="budget-tab__grand-label">Total / Month</span>
        <span className="budget-tab__grand-num budget-tab__grand-num--currency">{Math.round(grandTotals.targeted).toLocaleString()}</span>
        <span className="budget-tab__grand-num budget-tab__grand-num--currency">{Math.round(grandTotals.fallback).toLocaleString()}</span>
        <span className="budget-tab__grand-num budget-tab__grand-num--currency">{Math.round(grandTotals.lean).toLocaleString()}</span>
        <span className="budget-tab__totals-spacer" aria-hidden="true"></span>
      </div>
      <div className="budget-tab__annual-total">
        <span className="budget-tab__annual-label">Annual Total</span>
        <span className="budget-tab__annual-num budget-tab__annual-num--currency">{Math.round(grandTotals.targeted * 12).toLocaleString()}</span>
        <span className="budget-tab__annual-num budget-tab__annual-num--currency">{Math.round(grandTotals.fallback * 12).toLocaleString()}</span>
        <span className="budget-tab__annual-num budget-tab__annual-num--currency">{Math.round(grandTotals.lean * 12).toLocaleString()}</span>
        <span className="budget-tab__totals-spacer" aria-hidden="true"></span>
      </div>
    </div>
  );
}
