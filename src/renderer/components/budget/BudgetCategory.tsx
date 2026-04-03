import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import { BudgetLineItem } from './BudgetLineItem';
import type { BudgetItem, BudgetCategory } from '../../types/models';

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
    <div style={styles.section}>
      <div style={styles.header}>
        <h4 style={styles.title}>{CATEGORY_LABELS[category]}</h4>
        <button style={styles.addBtn} onClick={addItem}>+ Add Item</button>
      </div>
      {items.length === 0 ? (
        <div style={styles.empty}>No items yet.</div>
      ) : (
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Item</th>
              <th style={styles.thNum}>Targeted/mo</th>
              <th style={styles.thNum}>Fallback/mo</th>
              <th style={styles.thNum}>Lean/mo</th>
              <th style={{ width: 30 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map(item => (
              <BudgetLineItem key={item.id} item={item} />
            ))}
          </tbody>
          <tfoot>
            <tr style={styles.subtotalRow}>
              <td style={styles.subtotalLabel}>Subtotal</td>
              <td style={styles.subtotalNum}>{Math.round(subtotals.targeted).toLocaleString()}</td>
              <td style={styles.subtotalNum}>{Math.round(subtotals.fallback).toLocaleString()}</td>
              <td style={styles.subtotalNum}>{Math.round(subtotals.lean).toLocaleString()}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  section: { marginBottom: 24 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 14, fontWeight: 600, color: '#444', margin: 0 },
  addBtn: {
    fontSize: 12, padding: '4px 12px', border: '1px solid #4285f4', borderRadius: 4,
    background: '#fff', color: '#4285f4', cursor: 'pointer', fontWeight: 500,
  },
  empty: { fontSize: 13, color: '#aaa', padding: '8px 0' },
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { textAlign: 'left', fontSize: 11, fontWeight: 600, color: '#888', padding: '4px', borderBottom: '1px solid #e0e0e0' },
  thNum: { textAlign: 'right', fontSize: 11, fontWeight: 600, color: '#888', padding: '4px', borderBottom: '1px solid #e0e0e0' },
  subtotalRow: { borderTop: '1px solid #ddd' },
  subtotalLabel: { padding: '6px 4px', fontSize: 13, fontWeight: 600, color: '#555' },
  subtotalNum: { padding: '6px 4px', fontSize: 13, fontWeight: 600, color: '#333', textAlign: 'right' },
};
