import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { StockLot } from '../../types/models';

interface Props {
  lots: StockLot[];
  scenarioId: number;
}

export function UnvestedScheduleTable({ lots, scenarioId }: Props) {
  const { selectScenario, state } = useScenario();

  async function addLot() {
    await api.stockLotUpsert({ scenario_id: scenarioId, lot_type: 'unvested' });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  async function save(id: number, field: string, value: unknown) {
    await api.stockLotUpsert({ id, [field]: value });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  async function deleteLot(id: number) {
    await api.stockLotDelete(id);
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  function numBlur(id: number, field: string, current: unknown) {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const val = e.target.value === '' ? null : parseFloat(e.target.value);
      if (val !== current) save(id, field, val);
    };
  }

  function computeRow(lot: StockLot) {
    const shares = lot.shares ?? 0;
    const price = lot.assumed_price ?? 0;
    const gross = shares * price;
    const withholding = lot.withholding_pct ?? 0;
    const netCash = gross * (1 - withholding);
    return { gross, netCash };
  }

  const totals = lots.reduce(
    (t, lot) => {
      const c = computeRow(lot);
      return { gross: t.gross + c.gross, netCash: t.netCash + c.netCash };
    },
    { gross: 0, netCash: 0 },
  );

  return (
    <div style={styles.section}>
      <div style={styles.header}>
        <h4 style={styles.title}>Unvested Schedule</h4>
        <button style={styles.addBtn} onClick={addLot}>+ Add Lot</button>
      </div>
      {lots.length === 0 ? (
        <div style={styles.empty}>No unvested lots.</div>
      ) : (
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Vest Date</th>
              <th style={styles.thR}>Shares</th>
              <th style={styles.thR}>Price</th>
              <th style={styles.thR}>Gross Value</th>
              <th style={styles.thR}>Withhold %</th>
              <th style={styles.thR}>Net Cash</th>
              <th style={styles.thC}>Sell on Vest</th>
              <th style={{ width: 30 }}></th>
            </tr>
          </thead>
          <tbody>
            {lots.map(lot => {
              const c = computeRow(lot);
              return (
                <tr key={lot.id}>
                  <td style={styles.td}>
                    <input type="text" defaultValue={lot.vest_date ?? ''} onBlur={e => { if (e.target.value !== (lot.vest_date ?? '')) save(lot.id, 'vest_date', e.target.value || null); }} style={{ ...styles.input, width: 100 }} placeholder="YYYY-MM-DD" />
                  </td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.shares ?? ''} onBlur={numBlur(lot.id, 'shares', lot.shares)} style={styles.numInput} /></td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.assumed_price ?? ''} onBlur={numBlur(lot.id, 'assumed_price', lot.assumed_price)} style={styles.numInput} step="0.01" /></td>
                  <td style={styles.computed}>{c.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.withholding_pct ?? ''} onBlur={numBlur(lot.id, 'withholding_pct', lot.withholding_pct)} style={{ ...styles.numInput, width: 60 }} step="0.01" min="0" max="1" /></td>
                  <td style={styles.computed}>{c.netCash.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td style={styles.tdC}>
                    <input
                      type="checkbox"
                      checked={!!lot.sell_on_vest}
                      onChange={e => save(lot.id, 'sell_on_vest', e.target.checked ? 1 : 0)}
                    />
                  </td>
                  <td style={styles.tdAction}><button style={styles.deleteBtn} onClick={() => deleteLot(lot.id)}>✕</button></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={styles.totalsRow}>
              <td colSpan={3} style={styles.totalsLabel}>Totals</td>
              <td style={styles.totalsNum}>{totals.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td></td>
              <td style={styles.totalsNum}>{totals.netCash.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td colSpan={2}></td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  section: { marginBottom: 32 },
  header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 14, fontWeight: 600, color: '#444', margin: 0 },
  addBtn: {
    fontSize: 12, padding: '4px 12px', border: '1px solid #4285f4', borderRadius: 4,
    background: '#fff', color: '#4285f4', cursor: 'pointer', fontWeight: 500,
  },
  empty: { fontSize: 13, color: '#aaa', padding: '8px 0' },
  table: { width: '100%', borderCollapse: 'collapse', fontSize: 13 },
  th: { textAlign: 'left', fontSize: 11, fontWeight: 600, color: '#888', padding: '4px', borderBottom: '1px solid #e0e0e0' },
  thR: { textAlign: 'right', fontSize: 11, fontWeight: 600, color: '#888', padding: '4px', borderBottom: '1px solid #e0e0e0' },
  thC: { textAlign: 'center', fontSize: 11, fontWeight: 600, color: '#888', padding: '4px', borderBottom: '1px solid #e0e0e0' },
  td: { padding: '3px 4px' },
  tdR: { padding: '3px 4px', textAlign: 'right' },
  tdC: { padding: '3px 4px', textAlign: 'center' },
  tdAction: { padding: '3px 4px', textAlign: 'center' },
  input: { padding: '4px 6px', fontSize: 12, border: '1px solid #ddd', borderRadius: 3, outline: 'none' },
  numInput: { width: 75, padding: '4px 6px', fontSize: 12, border: '1px solid #ddd', borderRadius: 3, outline: 'none', textAlign: 'right' },
  computed: { padding: '3px 4px', textAlign: 'right', fontSize: 12, color: '#555', background: '#f8f9fa' },
  deleteBtn: { background: 'none', border: 'none', color: '#ccc', fontSize: 14, cursor: 'pointer' },
  totalsRow: { borderTop: '2px solid #333' },
  totalsLabel: { padding: '6px 4px', fontWeight: 700, color: '#333' },
  totalsNum: { padding: '6px 4px', textAlign: 'right', fontWeight: 700, color: '#333' },
};
