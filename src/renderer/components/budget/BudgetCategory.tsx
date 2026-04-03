import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import { BudgetLineItem } from './BudgetLineItem';
import type { BudgetItem, BudgetCategory } from '../../types/models';
import './BudgetCategory.css';

const CATEGORY_LABELS: Record<BudgetCategory, string> = {
  essentials: 'Essentials',
  healthcare: 'Healthcare',
  discretionary: 'Discretionary',
  giving: 'Giving',
};

interface Props {
  category: BudgetCategory;
  items: BudgetItem[];
  scenarioId: number;
}

export function BudgetCategorySection({ category, items, scenarioId }: Props) {
  const { selectScenario, state } = useScenario();

  async function addItem() {
    await api.budgetItemUpsert({
      scenario_id: scenarioId,
      category,
    });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  const subtotals = {
    targeted: items.reduce((s, i) => s + i.amount_targeted, 0),
    fallback: items.reduce((s, i) => s + i.amount_fallback, 0),
    lean: items.reduce((s, i) => s + i.amount_lean, 0),
  };

  return (
    <div className="budget-category__section">
      <div className="budget-category__header">
        <h4 className="budget-category__title">{CATEGORY_LABELS[category]}</h4>
        <button className="budget-category__add-btn" onClick={addItem}>+ Add Item</button>
      </div>
      {items.length === 0 ? (
        <div className="budget-category__empty">No items yet.</div>
      ) : (
        <table className="budget-category__table">
          <colgroup>
            <col />
            <col className="budget-category__col--amount" />
            <col className="budget-category__col--amount" />
            <col className="budget-category__col--amount" />
            <col className="budget-category__col--action" />
          </colgroup>
          <thead>
            <tr>
              <th className="budget-category__th">Item</th>
              <th className="budget-category__th budget-category__th--num">Targeted/mo</th>
              <th className="budget-category__th budget-category__th--num">Fallback/mo</th>
              <th className="budget-category__th budget-category__th--num">Lean/mo</th>
              <th className="budget-category__th budget-category__th--action"></th>
            </tr>
          </thead>
          <tbody>
            {items.map(item => (
              <BudgetLineItem key={item.id} item={item} />
            ))}
          </tbody>
          <tfoot>
            <tr className="budget-category__subtotal-row">
              <td className="budget-category__subtotal-label">Subtotal</td>
              <td className="budget-category__subtotal-num budget-category__subtotal-num--currency">{Math.round(subtotals.targeted).toLocaleString()}</td>
              <td className="budget-category__subtotal-num budget-category__subtotal-num--currency">{Math.round(subtotals.fallback).toLocaleString()}</td>
              <td className="budget-category__subtotal-num budget-category__subtotal-num--currency">{Math.round(subtotals.lean).toLocaleString()}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}
