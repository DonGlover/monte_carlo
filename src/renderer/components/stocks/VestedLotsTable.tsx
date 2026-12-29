import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { StockLot } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import './StockTables.css';

interface Props {
  lots: StockLot[];
  scenarioId: number;
}

export function VestedLotsTable({ lots, scenarioId }: Props) {
  const { selectScenario, state } = useScenario();
  const { validate, getError, getWarning } = useFieldValidation();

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
      const fieldKey = `${field}_${id}`;

      // Explicitly reject NaN values
      if (val !== null && isNaN(val)) {
        if (current != null) {
          e.target.value = String(current);
        } else {
          e.target.value = '';
        }
        validate(fieldKey, NaN); // Trigger validation to show error
        setTimeout(() => e.target.focus(), 0);
        return;
      }

      if (val !== null) {
        const isValid = validate(fieldKey, val);
        if (!isValid) {
          // Reset to saved value on validation error
          if (current != null) {
            e.target.value = String(current);
          } else {
            e.target.value = '';
          }
          setTimeout(() => e.target.focus(), 0);
          return;
        }
      }
      if (val !== current) save(id, field, val);
    };
  }

  function getFieldKey(field: string, id: number): string {
    return `${field}_${id}`;
  }

  // Tax rates from the scenario's sim_params (defaults mirror DEFAULT_SIM_PARAMS).
  let ltcgRate = 0.15;
  let ordinaryRate = 0.16;
  const simParamsRaw = state.activeScenario?.sim_params;
  if (simParamsRaw) {
    try {
      const p = JSON.parse(simParamsRaw);
      if (typeof p.capital_gains_rate === 'number') ltcgRate = p.capital_gains_rate;
      const eff = p.effective_income_tax_rate;
      if (typeof eff === 'number') ordinaryRate = eff;
      else if (eff && typeof eff.value === 'number') ordinaryRate = eff.value;
    } catch { /* keep defaults */ }
  }

  // Computed columns — mirrors the engine's RSU model (src/main/simulation/
  // rsu-deposits.ts) so this table shows the numbers the simulation will
  // deposit: long-term gains are offset by the loss pool (SUM of the vested
  // lots' loss_carryforward — the sheet carries one global input), consumed
  // in row order against positive long-term gains; short-term gains are not
  // offset and use the ordinary rate. Term: explicit label wins, otherwise
  // derived from the holding period (sale_year − acquisition year > 1).
  interface RowCalc {
    gross: number; gain: number; term: 'Long' | 'Short';
    lossApplied: number; taxableGain: number; tax: number; net: number;
  }

  function computeRows(rows: StockLot[]): Map<number, RowCalc> {
    let lossPool = 0;
    for (const l of rows) lossPool += l.loss_carryforward ?? 0;

    const out = new Map<number, RowCalc>();
    for (const lot of rows) {
      const shares = lot.shares ?? 0;
      const price = lot.assumed_price ?? 0;
      const gross = shares * price;
      const gain = gross - shares * (lot.cost_basis_per_share ?? 0);

      let term = lot.term;
      if (term !== 'Long' && term !== 'Short') {
        const acqYear = lot.acquisition_date ? parseInt(lot.acquisition_date.slice(0, 4), 10) : NaN;
        term = !isNaN(acqYear) && (lot.sale_year ?? 0) - acqYear > 1 ? 'Long' : 'Short';
      }

      let lossApplied = 0;
      let taxableGain = 0;
      let tax = 0;
      if (term === 'Long') {
        lossApplied = Math.min(lossPool, Math.max(gain, 0));
        lossPool -= lossApplied;
        taxableGain = Math.max(gain - lossApplied, 0);
        tax = taxableGain * ltcgRate;
      } else {
        taxableGain = Math.max(gain, 0);
        tax = taxableGain * ordinaryRate;
      }
      out.set(lot.id, { gross, gain, term, lossApplied, taxableGain, tax, net: gross - tax });
    }
    return out;
  }

  const rowCalcs = computeRows(lots);

  const totals = lots.reduce(
    (t, lot) => {
      const c = rowCalcs.get(lot.id)!;
      return { gross: t.gross + c.gross, gain: t.gain + c.gain, tax: t.tax + c.tax, net: t.net + c.net };
    },
    { gross: 0, gain: 0, tax: 0, net: 0 },
  );

  return (
    <div className="stock-table__section">
      <div className="stock-table__header">
        <h4 className="stock-table__title">Vested Lots</h4>
        <button className="stock-table__add-btn" onClick={addLot}>+ Add Lot</button>
      </div>
      {lots.length === 0 ? (
        <div className="stock-table__empty">No vested lots.</div>
      ) : (
        <table className="stock-table__table">
          <thead>
            <tr>
              <th className="stock-table__th">Acq. Date</th>
              <th className="stock-table__th stock-table__th--right">Shares</th>
              <th className="stock-table__th stock-table__th--right">Cost/Share</th>
              <th className="stock-table__th stock-table__th--right">Price</th>
              <th className="stock-table__th stock-table__th--right">Sale Year</th>
              <th className="stock-table__th stock-table__th--center">Term</th>
              <th className="stock-table__th stock-table__th--right">Carry Fwd</th>
              <th className="stock-table__th stock-table__th--right">Gross</th>
              <th className="stock-table__th stock-table__th--right">Gain</th>
              <th className="stock-table__th stock-table__th--right">Tax</th>
              <th className="stock-table__th stock-table__th--right">Net</th>
              <th className="stock-table__th stock-table__th--action"></th>
            </tr>
          </thead>
          <tbody>
            {lots.map(lot => {
              const c = rowCalcs.get(lot.id)!;
              return (
                <tr key={lot.id}>
                  <td className="stock-table__td">
                    <input type="text" defaultValue={lot.acquisition_date ?? ''} onBlur={e => { if (e.target.value !== (lot.acquisition_date ?? '')) save(lot.id, 'acquisition_date', e.target.value || null); }} className="stock-table__input stock-table__input--date" placeholder="YYYY-MM-DD" />
                  </td>
                  <td className="stock-table__td stock-table__td--right">
                    <div>
                      <input type="number" defaultValue={lot.shares ?? ''} onBlur={numBlur(lot.id, 'shares', lot.shares)} className="stock-table__num-input" />
                      {getError(getFieldKey('shares', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('shares', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__td stock-table__td--right">
                    <div>
                      <input type="number" defaultValue={lot.cost_basis_per_share ?? ''} onBlur={numBlur(lot.id, 'cost_basis_per_share', lot.cost_basis_per_share)} className="stock-table__num-input" step="0.01" />
                      {getError(getFieldKey('cost_basis_per_share', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('cost_basis_per_share', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__td stock-table__td--right">
                    <div>
                      <input type="number" defaultValue={lot.assumed_price ?? ''} onBlur={numBlur(lot.id, 'assumed_price', lot.assumed_price)} className="stock-table__num-input" step="0.01" />
                      {getError(getFieldKey('assumed_price', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('assumed_price', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__td stock-table__td--right">
                    <div>
                      <input type="number" defaultValue={lot.sale_year ?? ''} onBlur={numBlur(lot.id, 'sale_year', lot.sale_year)} className="stock-table__num-input stock-table__num-input--short" />
                      {getError(getFieldKey('sale_year', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('sale_year', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__td stock-table__td--center">
                    <select
                      value={lot.term ?? ''}
                      onChange={e => save(lot.id, 'term', e.target.value || null)}
                      className="stock-table__num-input stock-table__num-input--short"
                      title={c.term === (lot.term ?? '') ? 'Derived from holding period' : `Derived: ${c.term}`}
                    >
                      <option value="">Derive</option>
                      <option value="Long">Long</option>
                      <option value="Short">Short</option>
                    </select>
                  </td>
                  <td className="stock-table__td stock-table__td--right">
                    <div>
                      <input type="number" defaultValue={lot.loss_carryforward ?? ''} onBlur={numBlur(lot.id, 'loss_carryforward', lot.loss_carryforward)} className="stock-table__num-input" />
                      {getError(getFieldKey('loss_carryforward', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('loss_carryforward', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__computed">{c.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td className={`stock-table__computed ${c.gain >= 0 ? 'stock-table__computed--gain' : 'stock-table__computed--loss'}`}>{c.gain.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td className="stock-table__computed">{c.tax.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td className="stock-table__computed">{c.net.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td className="stock-table__td stock-table__td--action"><button className="stock-table__delete-btn" onClick={() => deleteLot(lot.id)}>✕</button></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="stock-table__totals-row">
              <td colSpan={7} className="stock-table__totals-label">Totals</td>
              <td className="stock-table__totals-num">{totals.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td className="stock-table__totals-num">{totals.gain.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td className="stock-table__totals-num">{totals.tax.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td className="stock-table__totals-num">{totals.net.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}
