import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { BudgetItem } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import './BudgetLineItem.css';

interface Props {
  item: BudgetItem;
}

export function BudgetLineItem({ item }: Props) {
  const { selectScenario, state } = useScenario();
  const { validate, getError, getWarning } = useFieldValidation();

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

      // Explicitly reject NaN values
      if (isNaN(val) && e.target.value !== '') {
        e.target.value = String((item as any)[field] ?? 0);
        validate(field, NaN); // Trigger validation to show error
        setTimeout(() => e.target.focus(), 0);
        return;
      }

      if (val != null && !isNaN(val)) {
        const isValid = validate(field, val);
        if (!isValid) {
          // Reset to saved value on validation error
          e.target.value = String((item as any)[field] ?? 0);
          setTimeout(() => e.target.focus(), 0);
          return;
        }
      }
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
          {getError('amount_targeted') && (
            <div style={{ color: '#dc3545', fontSize: '10px', marginTop: '2px' }}>
              {getError('amount_targeted')}
            </div>
          )}
          {getWarning('amount_targeted') && (
            <div style={{ color: '#ff9800', fontSize: '10px', marginTop: '2px' }}>
              {getWarning('amount_targeted')}
            </div>
          )}
        </div>
      </td>
      <td className="budget-line-item__num-cell">
        <div className="budget-line-item__currency-field">
          <input type="number" defaultValue={item.amount_fallback} onBlur={numBlur('amount_fallback')} className="budget-line-item__num-input" step="1" />
          {getError('amount_fallback') && (
            <div style={{ color: '#dc3545', fontSize: '10px', marginTop: '2px' }}>
              {getError('amount_fallback')}
            </div>
          )}
          {getWarning('amount_fallback') && (
            <div style={{ color: '#ff9800', fontSize: '10px', marginTop: '2px' }}>
              {getWarning('amount_fallback')}
            </div>
          )}
        </div>
      </td>
      <td className="budget-line-item__num-cell">
        <div className="budget-line-item__currency-field">
          <input type="number" defaultValue={item.amount_lean} onBlur={numBlur('amount_lean')} className="budget-line-item__num-input" step="1" />
          {getError('amount_lean') && (
            <div style={{ color: '#dc3545', fontSize: '10px', marginTop: '2px' }}>
              {getError('amount_lean')}
            </div>
          )}
          {getWarning('amount_lean') && (
            <div style={{ color: '#ff9800', fontSize: '10px', marginTop: '2px' }}>
              {getWarning('amount_lean')}
            </div>
          )}
        </div>
      </td>
      <td className="budget-line-item__action-cell">
        <button className="budget-line-item__delete-btn" onClick={handleDelete} title="Delete item">✕</button>
      </td>
    </tr>
  );
}
