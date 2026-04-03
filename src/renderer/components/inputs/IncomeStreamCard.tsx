import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { IncomeStream, IncomeStreamType, AnnuityType } from '../../types/models';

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
      if (val !== (stream as any)[field]) save(field, val);
    };
  }

  const isAnnuity = stream.type === 'annuity';
  const isNonQualified = isAnnuity && stream.annuity_type === 'non_qualified';

  return (
    <div style={styles.card}>
      <div style={styles.topRow}>
        <select
          value={stream.type}
          onChange={e => save('type', e.target.value)}
          style={styles.select}
        >
          {STREAM_TYPES.map(t => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <button style={styles.deleteBtn} onClick={handleDelete} title="Delete stream">✕</button>
      </div>
      <div style={styles.fields}>
        <div style={styles.field}>
          <label style={styles.label}>Label</label>
          <input
            type="text"
            defaultValue={stream.label ?? ''}
            onBlur={e => { if (e.target.value !== (stream.label ?? '')) save('label', e.target.value || null); }}
            style={{ ...styles.input, width: 140 }}
          />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Amount</label>
          <input type="number" defaultValue={stream.amount ?? ''} onBlur={numBlur('amount')} style={styles.input} step="100" />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>Start Year</label>
          <input type="number" defaultValue={stream.start_year ?? ''} onBlur={numBlur('start_year')} style={{ ...styles.input, width: 80 }} />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>End Year</label>
          <input type="number" defaultValue={stream.end_year ?? ''} onBlur={numBlur('end_year')} style={{ ...styles.input, width: 80 }} placeholder="∞" />
        </div>
        <div style={styles.field}>
          <label style={styles.label}>COLA</label>
          <input
            type="checkbox"
            checked={!!stream.has_cola}
            onChange={e => save('has_cola', e.target.checked ? 1 : 0)}
            style={{ marginTop: 4 }}
          />
        </div>
        {!!stream.has_cola && stream.type !== 'ss' && (
          <div style={styles.field}>
            <label style={styles.label}>COLA Effectiveness</label>
            <input type="number" defaultValue={stream.cola_effectiveness} onBlur={numBlur('cola_effectiveness')} style={{ ...styles.input, width: 80 }} step="0.01" min="0" max="1" />
          </div>
        )}
        <div style={styles.field}>
          <label style={styles.label}>Survivor %</label>
          <input type="number" defaultValue={stream.survivor_pct ?? ''} onBlur={numBlur('survivor_pct')} style={{ ...styles.input, width: 80 }} step="0.01" min="0" max="1" />
        </div>

        {isAnnuity && (
          <>
            <div style={styles.field}>
              <label style={styles.label}>Annuity Type</label>
              <select
                value={stream.annuity_type ?? 'qualified'}
                onChange={e => save('annuity_type', e.target.value)}
                style={styles.select}
              >
                {ANNUITY_TYPES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            {isNonQualified && (
              <>
                <div style={styles.field}>
                  <label style={styles.label}>Cost Basis</label>
                  <input type="number" defaultValue={stream.annuity_cost_basis ?? ''} onBlur={numBlur('annuity_cost_basis')} style={styles.input} step="100" />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Expected Return</label>
                  <input type="number" defaultValue={stream.annuity_expected_return ?? ''} onBlur={numBlur('annuity_expected_return')} style={{ ...styles.input, width: 80 }} step="0.01" />
                </div>
                <div style={styles.field}>
                  <label style={styles.label}>Basis Recovered</label>
                  <input type="number" value={stream.annuity_basis_recovered} readOnly style={{ ...styles.input, width: 80, background: '#f0f0f0' }} />
                </div>
              </>
            )}
          </>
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
  select: { fontSize: 12, padding: '3px 6px', border: '1px solid #ccc', borderRadius: 4 },
  deleteBtn: {
    marginLeft: 'auto', background: 'none', border: 'none', color: '#ccc',
    fontSize: 16, cursor: 'pointer', padding: '2px 6px',
  },
  fields: { display: 'flex', flexWrap: 'wrap', gap: '6px 16px', alignItems: 'flex-end' },
  field: { display: 'flex', flexDirection: 'column', gap: 2 },
  label: { fontSize: 11, fontWeight: 500, color: '#777' },
  input: {
    width: 110, padding: '5px 8px', fontSize: 13, border: '1px solid #ccc',
    borderRadius: 4, outline: 'none',
  },
};
