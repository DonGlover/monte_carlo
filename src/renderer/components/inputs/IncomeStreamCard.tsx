import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { IncomeStream, IncomeStreamType, AnnuityType } from '../../types/models';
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
      if (val !== (stream as any)[field]) save(field, val as any);
    };
  }

  function pctBlur(field: string) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const enteredPct = e.target.value === '' ? null : parseFloat(e.target.value);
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
                if (val !== stream.amount) save('amount', val as any);
                if (val !== null && !isNaN(val)) e.target.value = val.toLocaleString();
              }}
              className="income-stream-card__input"
              step="100"
            />
          </span>
        </div>
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">Start Year</label>
          <input type="number" defaultValue={stream.start_year ?? ''} onBlur={numBlur('start_year')} className="income-stream-card__input income-stream-card__input--w80" />
        </div>
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">End Year</label>
          <input type="number" defaultValue={stream.end_year ?? ''} onBlur={numBlur('end_year')} className="income-stream-card__input income-stream-card__input--w80" placeholder="∞" />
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
            <label className="income-stream-card__label">COLA Effectiveness</label>
            <input type="number" defaultValue={stream.cola_effectiveness} onBlur={numBlur('cola_effectiveness')} className="income-stream-card__input income-stream-card__input--w80" step="0.01" min="0" max="1" />
          </div>
        )}
        <div className="income-stream-card__field">
          <label className="income-stream-card__label">Survivor %</label>
          <input
            type="number"
            defaultValue={stream.survivor_pct == null ? '' : String(stream.survivor_pct * 100)}
            onBlur={pctBlur('survivor_pct')}
            className="income-stream-card__input income-stream-card__input--w80"
            step="1"
            min="0"
            max="100"
          />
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
                        if (val !== stream.annuity_cost_basis) save('annuity_cost_basis', val as any);
                        if (val !== null && !isNaN(val)) e.target.value = val.toLocaleString();
                      }}
                      className="income-stream-card__input"
                      step="100"
                    />
                  </span>
                </div>
                <div className="income-stream-card__field">
                  <label className="income-stream-card__label">Expected Return</label>
                  <input type="number" defaultValue={stream.annuity_expected_return ?? ''} onBlur={numBlur('annuity_expected_return')} className="income-stream-card__input income-stream-card__input--w80" step="0.01" />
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
