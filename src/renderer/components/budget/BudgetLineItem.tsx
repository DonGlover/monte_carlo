import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { BudgetItem } from '../../types/models';
import './BudgetLineItem.css';

interface Props {
  item: BudgetItem;
}

export function BudgetLineItem({ item }: Props) {
  const { selectScenario, state } = useScenario();

  async function save(field: string, value: unknown) {
    await api.budgetItemUpsert({ id: item.id, [field]: value });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  async function handleDelete() {
    await api.budgetItemDelete(item.id);
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  function numBlur(field: string) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const val = e.target.value === '' ? 0 : parseFloat(e.target.value);
      if (val !== (item as any)[field]) save(field, val);
    };
  }

  return (
    <tr className="budget-line-item__row">
      <td className="budget-line-item__label-cell">
        <input
          type="text"
          defaultValue={item.label ?? ''}
          onBlur={e => { if (e.target.value !== (item.label ?? '')) save('label', e.target.value || null); }}
          className="budget-line-item__label-input"
          placeholder="Item name"
        />
      </td>
      <td className="budget-line-item__num-cell">
        <div className="budget-line-item__currency-field">
          <input type="number" defaultValue={item.amount_targeted} onBlur={numBlur('amount_targeted')} className="budget-line-item__num-input" step="1" />
        </div>
      </td>
      <td className="budget-line-item__num-cell">
        <div className="budget-line-item__currency-field">
          <input type="number" defaultValue={item.amount_fallback} onBlur={numBlur('amount_fallback')} className="budget-line-item__num-input" step="1" />
        </div>
      </td>
      <td className="budget-line-item__num-cell">
        <div className="budget-line-item__currency-field">
          <input type="number" defaultValue={item.amount_lean} onBlur={numBlur('amount_lean')} className="budget-line-item__num-input" step="1" />
        </div>
      </td>
      <td className="budget-line-item__action-cell">
        <button className="budget-line-item__delete-btn" onClick={handleDelete} title="Delete item">✕</button>
      </td>
    </tr>
  );
}
