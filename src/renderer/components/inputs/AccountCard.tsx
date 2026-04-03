import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { Account, AccountType } from '../../types/models';

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: '401k', label: '401(k)' },
  { value: 'ira', label: 'IRA' },
  { value: 'roth_401k', label: 'Roth 401(k)' },
  { value: 'roth_ira', label: 'Roth IRA' },
  { value: 'taxable', label: 'Taxable' },
];

interface Props {
  account: Account;
}

export function AccountCard({ account }: Props) {
  const { selectScenario, state } = useScenario();

  async function save(field: string, value: unknown) {
    await api.accountUpsert({ id: account.id, [field]: value });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  async function handleDelete() {
    await api.accountDelete(account.id);
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  function numBlur(field: string) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const val = e.target.value === '' ? null : parseFloat(e.target.value);
      if (val !== (account as any)[field]) save(field, val);
    };
  }

  return (
    <div style={styles.card}>
      <div style={styles.topRow}>
        <span style={styles.typeBadge}>
          {ACCOUNT_TYPES.find(t => t.value === account.account_type)?.label ?? account.account_type}
        </span>
        <select
          value={account.account_type}
          onChange={e => save('account_type', e.target.value)}
          style={styles.select}
        >
          {ACCOUNT_TYPES.map(t => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <button style={styles.deleteBtn} onClick={handleDelete} title="Delete account">✕</button>
      </div>
      <div style={styles.fields}>
        <div style={styles.field}>
          <label style={styles.label}>Label</label>
          <input
            type="text"
            defaultValue={account.label ?? ''}
            onBlur={e => { if (e.target.value !== (account.label ?? '')) save('label', e.target.value || null); }}
            style={{ ...styles.input, width: 140 }}
          />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Balance</label>
          <input type="number" defaultValue={account.balance} onBlur={numBlur('balance')} style={styles.input} step="100" />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Equity Alloc %</label>
          <input
            type="number"
            defaultValue={account.equity_alloc_pct ?? ''}
            onBlur={numBlur('equity_alloc_pct')}
            style={{ ...styles.input, width: 80 }}
            placeholder="default"
            step="0.01"
            min="0"
            max="1"
          />
        </div>
        {account.account_type === 'taxable' && (
          <div style={styles.field}>
            <label style={styles.label}>Cost Basis</label>
            <input type="number" defaultValue={account.cost_basis ?? ''} onBlur={numBlur('cost_basis')} style={styles.input} step="100" />
          </div>
        )}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  card: {
    padding: '10px 12px', border: '1px solid #ddd', borderRadius: 8,
    background: '#fff', marginBottom: 6,
  },
  topRow: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 },
  typeBadge: {
    fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 4,
    background: '#e8f0fe', color: '#4285f4', display: 'none',
  },
  select: { fontSize: 12, padding: '3px 6px', border: '1px solid #ccc', borderRadius: 4 },
  deleteBtn: {
    marginLeft: 'auto', background: 'none', border: 'none', color: '#ccc',
    fontSize: 16, cursor: 'pointer', padding: '2px 6px',
  },
  fields: { display: 'flex', flexWrap: 'wrap', gap: '6px 16px' },
  field: { display: 'flex', flexDirection: 'column', gap: 2 },
  label: { fontSize: 11, fontWeight: 500, color: '#777' },
  input: {
    width: 110, padding: '5px 8px', fontSize: 13, border: '1px solid #ccc',
    borderRadius: 4, outline: 'none',
  },
};
