import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { BudgetItem } from '../../types/models';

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
    <tr style={styles.row}>
      <td style={styles.labelCell}>
        <input
          type="text"
          defaultValue={item.label ?? ''}
          onBlur={e => { if (e.target.value !== (item.label ?? '')) save('label', e.target.value || null); }}
          style={styles.labelInput}
          placeholder="Item name"
        />
      </td>
      <td style={styles.numCell}>
        <input type="number" defaultValue={item.amount_targeted} onBlur={numBlur('amount_targeted')} style={styles.numInput} step="1" />
      </td>
      <td style={styles.numCell}>
        <input type="number" defaultValue={item.amount_fallback} onBlur={numBlur('amount_fallback')} style={styles.numInput} step="1" />
      </td>
      <td style={styles.numCell}>
        <input type="number" defaultValue={item.amount_lean} onBlur={numBlur('amount_lean')} style={styles.numInput} step="1" />
      </td>
      <td style={styles.actionCell}>
        <button style={styles.deleteBtn} onClick={handleDelete} title="Delete item">✕</button>
      </td>
    </tr>
  );
}

const styles: Record<string, React.CSSProperties> = {
  row: {},
  labelCell: { padding: '3px 4px' },
  numCell: { padding: '3px 4px', textAlign: 'right' },
  actionCell: { padding: '3px 4px', width: 30, textAlign: 'center' },
  labelInput: {
    width: '100%', padding: '4px 6px', fontSize: 13, border: '1px solid #ddd',
    borderRadius: 3, outline: 'none',
  },
  numInput: {
    width: 90, padding: '4px 6px', fontSize: 13, border: '1px solid #ddd',
    borderRadius: 3, outline: 'none', textAlign: 'right',
  },
  deleteBtn: {
    background: 'none', border: 'none', color: '#ccc', fontSize: 14,
    cursor: 'pointer', padding: '2px 4px',
  },
};
