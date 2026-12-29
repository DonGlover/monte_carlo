import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { StockLot } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import './StockTables.css';

interface Props {
  lots: StockLot[];
  scenarioId: number;
}

export function UnvestedScheduleTable({ lots, scenarioId }: Props) {
  const { selectScenario, state } = useScenario();
  const { validate, getError, getWarning } = useFieldValidation();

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
    <div className="stock-table__section">
      <div className="stock-table__header">
        <h4 className="stock-table__title">Unvested Schedule</h4>
        <button className="stock-table__add-btn" onClick={addLot}>+ Add Lot</button>
      </div>
      {lots.length === 0 ? (
        <div className="stock-table__empty">No unvested lots.</div>
      ) : (
        <table className="stock-table__table">
          <thead>
            <tr>
              <th className="stock-table__th">Vest Date</th>
              <th className="stock-table__th stock-table__th--right">Shares</th>
              <th className="stock-table__th stock-table__th--right">Price</th>
              <th className="stock-table__th stock-table__th--right">Gross Value</th>
              <th className="stock-table__th stock-table__th--right">Withhold %</th>
              <th className="stock-table__th stock-table__th--right">Net Cash</th>
              <th className="stock-table__th stock-table__th--center">Sell on Vest</th>
              <th className="stock-table__th stock-table__th--right" title="Liquidation year — used when Sell on Vest is off">Sale Year</th>
              <th className="stock-table__th stock-table__th--action"></th>
            </tr>
          </thead>
          <tbody>
            {lots.map(lot => {
              const c = computeRow(lot);
              return (
                <tr key={lot.id}>
                  <td className="stock-table__td">
                    <input type="text" defaultValue={lot.vest_date ?? ''} onBlur={e => { if (e.target.value !== (lot.vest_date ?? '')) save(lot.id, 'vest_date', e.target.value || null); }} className="stock-table__input stock-table__input--date" placeholder="YYYY-MM-DD" />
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
                      <input type="number" defaultValue={lot.assumed_price ?? ''} onBlur={numBlur(lot.id, 'assumed_price', lot.assumed_price)} className="stock-table__num-input" step="0.01" />
                      {getError(getFieldKey('assumed_price', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('assumed_price', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__computed">{c.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td className="stock-table__td stock-table__td--right">
                    <div>
                      <input
                        type="number"
                        defaultValue={lot.withholding_pct != null ? (lot.withholding_pct * 100).toFixed(1) : ''}
                        onBlur={(e) => {
                          const pctVal = e.target.value === '' ? null : parseFloat(e.target.value);
                          const fieldKey = getFieldKey('withholding_pct', lot.id);
                          if (pctVal !== null) {
                            const isValid = validate(fieldKey, pctVal);
                            if (!isValid) {
                              setTimeout(() => e.target.focus(), 0);
                              return;
                            }
                            const decVal = pctVal / 100;
                            if (decVal !== lot.withholding_pct) {
                              save(lot.id, 'withholding_pct', decVal);
                            }
                          } else if (lot.withholding_pct !== null) {
                            save(lot.id, 'withholding_pct', null);
                          }
                        }}
                        className="stock-table__num-input stock-table__num-input--short"
                        step="0.1"
                        min="0"
                        max="100"
                      />
                      {getError(getFieldKey('withholding_pct', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('withholding_pct', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__computed">{c.netCash.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                  <td className="stock-table__td stock-table__td--center">
                    <input
                      type="checkbox"
                      checked={!!lot.sell_on_vest}
                      onChange={e => save(lot.id, 'sell_on_vest', e.target.checked ? 1 : 0)}
                    />
                  </td>
                  <td className="stock-table__td stock-table__td--right">
                    <div>
                      <input type="number" defaultValue={lot.sale_year ?? ''} onBlur={numBlur(lot.id, 'sale_year', lot.sale_year)} className="stock-table__num-input stock-table__num-input--short" disabled={!!lot.sell_on_vest} title={lot.sell_on_vest ? 'Not used when selling on vest' : 'Deposit year for held shares (net of withholding, gain-free)'} />
                      {getError(getFieldKey('sale_year', lot.id)) && (
                        <div style={{ color: '#dc3545', fontSize: '9px', marginTop: '1px' }}>
                          {getError(getFieldKey('sale_year', lot.id))}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="stock-table__td stock-table__td--action"><button className="stock-table__delete-btn" onClick={() => deleteLot(lot.id)}>✕</button></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="stock-table__totals-row">
              <td colSpan={3} className="stock-table__totals-label">Totals</td>
              <td className="stock-table__totals-num">{totals.gross.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td></td>
              <td className="stock-table__totals-num">{totals.netCash.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
              <td colSpan={3}></td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  );
}
