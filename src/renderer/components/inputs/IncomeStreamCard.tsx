import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { IncomeStream, IncomeStreamType, AnnuityType } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import './IncomeStreamCard.css';

const STREAM_TYPES: { value: IncomeStreamType; label: string }[] = [
  { value: 'ss', label: 'Social Security' },
  { value: 'pension', label: 'Pension' },
  { value: 'annuity', label: 'Annuity' },
  { value: 'other', label: 'Other' },
];

const ANNUITY_TYPES: { value: AnnuityType; label: string }[] = [
  { value: 'qualified', label: 'Qualified' },
  { value: 'non_qualified', label: 'Non-Qualified' },
  { value: 'roth', label: 'Roth' },
];

interface Props {
  stream: IncomeStream;
}

export function IncomeStreamCard({ stream }: Props) {
  const { selectScenario, state } = useScenario();
  const { validate, getError, getWarning } = useFieldValidation();

  async function save(field: string, value: unknown) {
    await api.incomeStreamUpsert({ id: stream.id, [field]: value });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  async function handleDelete() {
    await api.incomeStreamDelete(stream.id);
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  function numBlur(field: string) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const val = e.target.value === '' ? null : parseFloat(e.target.value);

      // Reject NaN and Infinity
      if (val !== null && (isNaN(val) || !isFinite(val))) {
        e.target.value = (stream as any)[field] != null ? String((stream as any)[field]) : '';
        return;
      }

      if (val !== (stream as any)[field]) save(field, val as any);
    };
  }

  function pctBlur(field: string) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const enteredPct = e.target.value === '' ? null : parseFloat(e.target.value);

      // Reject NaN and Infinity
      if (enteredPct !== null && (isNaN(enteredPct) || !isFinite(enteredPct))) {
        e.target.value = (stream as any)[field] != null ? String((stream as any)[field] * 100) : '';
        return;
      }

      const fraction = enteredPct === null ? null : enteredPct / 100;
      if (fraction !== (stream as any)[field]) save(field, fraction as any);
    };
  }

  const isAnnuity = stream.type === 'annuity';
  const isNonQualified = isAnnuity && stream.annuity_type === 'non_qualified';

  return (
    <div className="income-stream-card">
      <div className="income-stream-card__top-row">
        <select
          value={stream.type}
          onChange={e => save('type', e.target.value)}
          className="income-stream-card__select"
        >
          {STREAM_TYPES.map(t => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <button className="income-stream-card__delete-btn" onClick={handleDelete} title="Delete stream">✕</button>
      </div>
      <div className="income-stream-card__fields">
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">Label</label>
          <input
            type="text"
            defaultValue={stream.label ?? ''}
            onBlur={e => { if (e.target.value !== (stream.label ?? '')) save('label', e.target.value || null); }}
            className="income-stream-card__input income-stream-card__input--w140"
          />
        </div>
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">Amount</label>
          <span className="income-stream-card__input-wrap">
            <span className="income-stream-card__dollar">$</span>
            <input
              type="text"
              defaultValue={stream.amount != null ? stream.amount.toLocaleString() : ''}
              onBlur={e => {
                const raw = e.target.value.replace(/,/g, '');
                const val = raw === '' ? null : parseFloat(raw);
                if (val !== null) {
                  const isValid = validate('amount', val);
                  if (!isValid) {
                    setTimeout(() => e.target.focus(), 0);
                    return;
                  }
                }
                if (val !== stream.amount) save('amount', val as any);
                if (val !== null && !isNaN(val)) e.target.value = val.toLocaleString();
              }}
              className="income-stream-card__input"
              step="100"
            />
          </span>
          {getError('amount') && (
            <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
              {getError('amount')}
            </div>
          )}
          {getWarning('amount') && (
            <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
              {getWarning('amount')}
            </div>
          )}
        </div>
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">Start Year</label>
          <input
            type="number"
            defaultValue={stream.start_year ?? ''}
            onBlur={(e) => {
              const val = e.target.value === '' ? null : parseFloat(e.target.value);
              if (val !== null) {
                const isValid = validate('start_year', val);
                if (!isValid) {
                  // Reset to saved value on validation error
                  if (stream.start_year != null) {
                    e.target.value = String(stream.start_year);
                  } else {
                    e.target.value = '';
                  }
                  setTimeout(() => e.target.focus(), 0);
                  return;
                }
                if (val !== stream.start_year) save('start_year', val as any);
              } else if (stream.start_year !== null) {
                save('start_year', null);
              }
            }}
            className="income-stream-card__input income-stream-card__input--w80"
          />
          {getError('start_year') && (
            <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
              {getError('start_year')}
            </div>
          )}
          {getWarning('start_year') && (
            <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
              {getWarning('start_year')}
            </div>
          )}
        </div>
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">End Year</label>
          <input
            type="number"
            defaultValue={stream.end_year ?? ''}
            onBlur={(e) => {
              const val = e.target.value === '' ? null : parseFloat(e.target.value);
              if (val !== null) {
                const isValid = validate('end_year', val);
                if (!isValid) {
                  // Reset to saved value on validation error
                  if (stream.end_year != null) {
                    e.target.value = String(stream.end_year);
                  } else {
                    e.target.value = '';
                  }
                  setTimeout(() => e.target.focus(), 0);
                  return;
                }
                if (val !== stream.end_year) save('end_year', val as any);
              } else if (stream.end_year !== null) {
                save('end_year', null);
              }
            }}
            className="income-stream-card__input income-stream-card__input--w80"
            placeholder="--"
          />
          {getError('end_year') && (
            <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
              {getError('end_year')}
            </div>
          )}
          {getWarning('end_year') && (
            <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
              {getWarning('end_year')}
            </div>
          )}
        </div>
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">COLA</label>
          <input
            type="checkbox"
            checked={!!stream.has_cola}
            onChange={e => save('has_cola', e.target.checked ? 1 : 0)}
            className="income-stream-card__checkbox"
          />
        </div>
        {!!stream.has_cola && stream.type !== 'ss' && (
          <div className="income-stream-card__field">
            <label className="income-stream-card__label">COLA Effectiveness (%)</label>
            <input
              type="number"
              defaultValue={stream.cola_effectiveness != null ? (stream.cola_effectiveness * 100).toFixed(1) : ''}
              onBlur={(e) => {
                const pctValue = e.target.value === '' ? null : parseFloat(e.target.value);
                if (pctValue !== null) {
                  const isValid = validate('cola_effectiveness', pctValue);
                  if (!isValid) {
                    setTimeout(() => e.target.focus(), 0);
                    return;
                  }
                  const decimalValue = pctValue / 100;
                  if (decimalValue !== stream.cola_effectiveness) {
                    save('cola_effectiveness', decimalValue);
                  }
                } else if (stream.cola_effectiveness !== null) {
                  save('cola_effectiveness', null);
                }
              }}
              className="income-stream-card__input income-stream-card__input--w80"
              step="0.1"
              min="0"
              max="100"
            />
            {getError('cola_effectiveness') && (
              <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
                {getError('cola_effectiveness')}
              </div>
            )}
            {getWarning('cola_effectiveness') && (
              <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
                {getWarning('cola_effectiveness')}
              </div>
            )}
          </div>
        )}
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">Survivor %</label>
          <input
            type="number"
            defaultValue={stream.survivor_pct == null ? '' : String(stream.survivor_pct * 100)}
            onBlur={(e) => {
              const pctValue = e.target.value === '' ? null : parseFloat(e.target.value);
              if (pctValue !== null) {
                const isValid = validate('survivor_pct', pctValue);
                if (!isValid) {
                  setTimeout(() => e.target.focus(), 0);
                  return;
                }
                const decimalValue = pctValue / 100;
                if (decimalValue !== stream.survivor_pct) {
                  save('survivor_pct', decimalValue);
                }
              } else if (stream.survivor_pct !== null) {
                save('survivor_pct', null);
              }
            }}
            className="income-stream-card__input income-stream-card__input--w80"
            step="1"
            min="0"
            max="100"
          />
          {getError('survivor_pct') && (
            <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
              {getError('survivor_pct')}
            </div>
          )}
          {getWarning('survivor_pct') && (
            <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
              {getWarning('survivor_pct')}
            </div>
          )}
        </div>

        {isAnnuity && (
          <>
            <div className="income-stream-card__field">
              <label className="income-stream-card__label">Annuity Type</label>
              <select
                value={stream.annuity_type ?? 'qualified'}
                onChange={e => save('annuity_type', e.target.value)}
                className="income-stream-card__select"
              >
                {ANNUITY_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            {isNonQualified && (
              <>
                <div className="income-stream-card__field">
                  <label className="income-stream-card__label">Cost Basis</label>
                  <span className="income-stream-card__input-wrap">
                    <span className="income-stream-card__dollar">$</span>
                    <input
                      type="text"
                      defaultValue={stream.annuity_cost_basis != null ? stream.annuity_cost_basis.toLocaleString() : ''}
                      onBlur={e => {
                        const raw = e.target.value.replace(/,/g, '');
                        const val = raw === '' ? null : parseFloat(raw);
                        if (val !== null) {
                          const isValid = validate('balance', val);
                          if (!isValid) {
                            if (!isNaN(val)) e.target.value = val.toLocaleString();
                            setTimeout(() => e.target.focus(), 0);
                            return;
                          }
                        }
                        if (val !== stream.annuity_cost_basis) save('annuity_cost_basis', val as any);
                        if (val !== null && !isNaN(val)) e.target.value = val.toLocaleString();
                      }}
                      className="income-stream-card__input"
                      step="100"
                    />
                  </span>
                  {getError('balance') && (
                    <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
                      {getError('balance')}
                    </div>
                  )}
                  {getWarning('balance') && (
                    <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
                      {getWarning('balance')}
                    </div>
                  )}
                </div>
                <div className="income-stream-card__field">
                  <label className="income-stream-card__label">Expected Return (%)</label>
                  <input
                    type="number"
                    defaultValue={stream.annuity_expected_return ?? ''}
                    onBlur={(e) => {
                      const val = e.target.value === '' ? null : parseFloat(e.target.value);
                      if (val !== null) {
                        const isValid = validate('annuity_expected_return', val);
                        if (!isValid) {
                          setTimeout(() => e.target.focus(), 0);
                          return;
                        }
                        if (val !== stream.annuity_expected_return) save('annuity_expected_return', val as any);
                      } else if (stream.annuity_expected_return !== null) {
                        save('annuity_expected_return', null);
                      }
                    }}
                    className="income-stream-card__input income-stream-card__input--w80"
                    step="0.1"
                  />
                  {getError('annuity_expected_return') && (
                    <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
                      {getError('annuity_expected_return')}
                    </div>
                  )}
                  {getWarning('annuity_expected_return') && (
                    <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
                      {getWarning('annuity_expected_return')}
                    </div>
                  )}
                </div>
                <div className="income-stream-card__field">
                  <label className="income-stream-card__label">Basis Recovered</label>
                  <input type="number" value={stream.annuity_basis_recovered} readOnly className="income-stream-card__input income-stream-card__input--w80 income-stream-card__input--readonly" />
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
