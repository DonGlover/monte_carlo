import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { Account, AccountType } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import './AccountCard.css';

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
  const { validate, getError, getWarning } = useFieldValidation();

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
      if (val !== (account as any)[field]) save(field, val as any);
    };
  }

  function equityBlur(e: React.FocusEvent<HTMLInputElement>) {
    // Convert from percentage (0-100) to decimal (0-1)
    const pctValue = e.target.value === '' ? null : parseFloat(e.target.value);
    if (pctValue === null) {
      if (account.equity_alloc_pct !== null) save('equity_alloc_pct', null);
      return;
    }
    // Clamp to 0-100, convert to 0-1
    const decimalValue = Math.max(0, Math.min(100, pctValue)) / 100;
    if (decimalValue !== account.equity_alloc_pct) {
      save('equity_alloc_pct', decimalValue);
    }
    // Update display to show the clamped percentage
    e.target.value = (decimalValue * 100).toFixed(0);
  }

  return (
    <div className="account-card">
      <div className="account-card__top-row">
        <span className="account-card__type-badge">
          {ACCOUNT_TYPES.find(t => t.value === account.account_type)?.label ?? account.account_type}
        </span>
        <select
          value={account.account_type}
          onChange={e => save('account_type', e.target.value)}
          className="account-card__select"
        >
          {ACCOUNT_TYPES.map(t => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <button className="account-card__delete-btn" onClick={handleDelete} title="Delete account">✕</button>
      </div>
      <div className="account-card__fields">
        <div className="account-card__field">
          <label className="account-card__label">Label</label>
          <input
            type="text"
            defaultValue={account.label ?? ''}
            onBlur={e => { if (e.target.value !== (account.label ?? '')) save('label', e.target.value || null); }}
            className="account-card__input account-card__input--w140"
          />
        </div>
        <div className="account-card__field">
          <label className="account-card__label">Balance</label>
          <div>
            <span className="account-card__input-wrap">
              <span className="account-card__dollar">$</span>
              <input
                type="text"
                defaultValue={account.balance != null ? account.balance.toLocaleString() : ''}
                onBlur={e => {
                  // Remove commas for parsing
                  const raw = e.target.value.replace(/,/g, '');
                  const val = raw === '' ? null : parseFloat(raw);

                  // Explicitly reject NaN values
                  if (val !== null && isNaN(val)) {
                    if (account.balance != null) {
                      e.target.value = account.balance.toLocaleString();
                    } else {
                      e.target.value = '';
                    }
                    validate('balance', val); // Trigger validation to show error
                    setTimeout(() => e.target.focus(), 0);
                    return;
                  }

                  if (val !== null) {
                    const isValid = validate('balance', val);
                    if (!isValid) {
                      if (account.balance != null) {
                        e.target.value = account.balance.toLocaleString();
                      } else {
                        e.target.value = '';
                      }
                      setTimeout(() => e.target.focus(), 0);
                      return;
                    }
                  }
                  if (val !== account.balance) save('balance', val as any);
                  // Reformat with commas
                  if (val !== null && !isNaN(val)) e.target.value = val.toLocaleString();
                }}
                className="account-card__input"
                step="100"
              />
            </span>
            {getError('balance') && (
              <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px', fontWeight: 'bold', backgroundColor: '#ffe0e0', padding: '4px 6px', borderRadius: '3px', border: '1px solid #dc3545' }}>
                ❌ {getError('balance')}
              </div>
            )}
            {getWarning('balance') && (
              <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px', fontWeight: 'bold', backgroundColor: '#fff5e6', padding: '4px 6px', borderRadius: '3px', border: '1px solid #ff9800' }}>
                {getWarning('balance')}
              </div>
            )}
          </div>
        </div>
        <div className="account-card__field">
          <label className="account-card__label" title="Post-retirement only; pre-retirement uses scenario default">Equity Alloc %</label>
          <input
            type="number"
            defaultValue={account.equity_alloc_pct !== null ? (account.equity_alloc_pct * 100).toFixed(0) : ''}
            onBlur={equityBlur}
            className="account-card__input account-card__input--w80"
            placeholder="default"
            step="1"
            min="0"
            max="100"
            title="Enter 0-100. Only used post-retirement; pre-retirement uses scenario default."
          />
        </div>
        {account.account_type === 'taxable' && (
          <div className="account-card__field">
            <label className="account-card__label">Cost Basis</label>
              <span className="account-card__input-wrap">
                <span className="account-card__dollar">$</span>
                <input
                  type="text"
                  defaultValue={account.cost_basis != null ? account.cost_basis.toLocaleString() : ''}
                  onBlur={e => {
                    const raw = e.target.value.replace(/,/g, '');
                    const val = raw === '' ? null : parseFloat(raw);
                    if (val !== account.cost_basis) save('cost_basis', val as any);
                    if (val !== null && !isNaN(val)) e.target.value = val.toLocaleString();
                  }}
                  className="account-card__input"
                  step="100"
                />
              </span>
          </div>
        )}
      </div>
    </div>
  );
}
