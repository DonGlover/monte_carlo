import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { StockLot } from '../../types/models';

interface Props {
  lots: StockLot[];
  scenarioId: number;
}

export function VestedLotsTable({ lots, scenarioId }: Props) {
  const { selectScenario, state } = useScenario();

  async function addLot() {
    await api.stockLotUpsert({ scenario_id: scenarioId, lot_type: 'vested' });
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

  // Computed columns
  function computeRow(lot: StockLot) {
    const shares = lot.shares ?? 0;
    const price = lot.assumed_price ?? 0;
    const costBasis = lot.cost_basis_per_share ?? 0;
    const gross = shares * price;
    const gain = gross - shares * costBasis;
    const taxRate = 0.15; // capital gains
    const tax = gain > 0 ? gain * taxRate : 0;
    const net = gross - tax;
    return { gross, gain, tax, net };
  }

  const totals = lots.reduce(
    (t, lot) => {
      const c = computeRow(lot);
      return { gross: t.gross + c.gross, gain: t.gain + c.gain, tax: t.tax + c.tax, net: t.net + c.net };
    },
    { gross: 0, gain: 0, tax: 0, net: 0 },
  );

  return (
    <div style={styles.section}>
      <div style={styles.header}>
        <h4 style={styles.title}>Vested Lots</h4>
        <button style={styles.addBtn} onClick={addLot}>+ Add Lot</button>
      </div>
      {lots.length === 0 ? (
        <div style={styles.empty}>No vested lots.</div>
      ) : (
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Acq. Date</th>
              <th style={styles.thR}>Shares</th>
              <th style={styles.thR}>Cost/Share</th>
              <th style={styles.thR}>Price</th>
              <th style={styles.thR}>Sale Year</th>
              <th style={styles.thR}>Carry Fwd</th>
              <th style={styles.thR}>Gross</th>
              <th style={styles.thR}>Gain</th>
              <th style={styles.thR}>Tax</th>
              <th style={styles.thR}>Net</th>
              <th style={{ width: 30 }}></th>
            </tr>
          </thead>
          <tbody>
            {lots.map(lot => {
              const c = computeRow(lot);
              return (
                <tr key={lot.id}>
                  <td style={styles.td}>
                    <input type="text" defaultValue={lot.acquisition_date ?? ''} onBlur={e => { if (e.target.value !== (lot.acquisition_date ?? '')) save(lot.id, 'acquisition_date', e.target.value || null); }} style={{ ...styles.input, width: 100 }} placeholder="YYYY-MM-DD" />
                  </td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.shares ?? ''} onBlur={numBlur(lot.id, 'shares', lot.shares)} style={styles.numInput} /></td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.cost_basis_per_share ?? ''} onBlur={numBlur(lot.id, 'cost_basis_per_share', lot.cost_basis_per_share)} style={styles.numInput} step="0.01" /></td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.assumed_price ?? ''} onBlur={numBlur(lot.id, 'assumed_price', lot.assumed_price)} style={styles.numInput} step="0.01" /></td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.sale_year ?? ''} onBlur={numBlur(lot.id, 'sale_year', lot.sale_year)} style={{ ...styles.numInput, width: 60 }} /></td>
                  <td style={styles.tdR}><input type="number" defaultValue={lot.loss_carryforward ?? ''} onBlur={numBlur(lot.id, 'loss_carryforward', lot.loss_carryforward)} style={styles.numInput} /></td>
                  <td style={styles.computed}>{c.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td style={{ ...styles.computed, color: c.gain >= 0 ? '#34a853' : '#ea4335' }}>{c.gain.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td style={styles.computed}>{c.tax.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td style={styles.computed}>{c.net.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td style={styles.tdAction}><button style={styles.deleteBtn} onClick={() => deleteLot(lot.id)}>✕</button></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr style={styles.totalsRow}>
              <td colSpan={6} style={styles.totalsLabel}>Totals</td>
              <td style={styles.totalsNum}>{totals.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td style={styles.totalsNum}>{totals.gain.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td style={styles.totalsNum}>{totals.tax.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td style={styles.totalsNum}>{totals.net.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td></td>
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
  td: { padding: '3px 4px' },
  tdR: { padding: '3px 4px', textAlign: 'right' },
  tdAction: { padding: '3px 4px', textAlign: 'center' },
  input: { padding: '4px 6px', fontSize: 12, border: '1px solid #ddd', borderRadius: 3, outline: 'none' },
  numInput: { width: 75, padding: '4px 6px', fontSize: 12, border: '1px solid #ddd', borderRadius: 3, outline: 'none', textAlign: 'right' },
  computed: { padding: '3px 4px', textAlign: 'right', fontSize: 12, color: '#555', background: '#f8f9fa' },
  deleteBtn: { background: 'none', border: 'none', color: '#ccc', fontSize: 14, cursor: 'pointer' },
  totalsRow: { borderTop: '2px solid #333' },
  totalsLabel: { padding: '6px 4px', fontWeight: 700, color: '#333' },
  totalsNum: { padding: '6px 4px', textAlign: 'right', fontWeight: 700, color: '#333' },
};
