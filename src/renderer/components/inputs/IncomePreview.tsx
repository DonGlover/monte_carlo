import { useMemo } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import type { SimParams } from '../../types/models';
import './IncomePreview.css';

function fmtK(n: number): string {
  if (n < 1) return '—';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `$${Math.round(n / 1_000)}k`;
  return `$${Math.round(n).toLocaleString()}`;
}

export function IncomePreview() {
  const { state } = useScenario();
  const scenario = state.activeScenario;

  const { rows, hasSS, hasPension, hasOther } = useMemo(() => {
    const empty = { rows: [] as Row[], hasSS: false, hasPension: false, hasOther: false };
    if (!scenario) return empty;

    const streams = scenario.incomeStreams ?? [];
    if (streams.length === 0) return empty;

    let simParams: SimParams;
    try {
      simParams = JSON.parse(scenario.sim_params);
    } catch {
      return empty;
    }

    // inflation_mean may be Annotated<number> or plain number
    const infMean = simParams.inflation_mean as any;
    const cpiRate: number = typeof infMean === 'object' && infMean !== null
      ? (infMean.value ?? 0.025)
      : (infMean ?? 0.025);

    const persons = scenario.persons ?? [];
    const maxPlanYear = persons.reduce(
      (max, p) => (p.plan_through_year != null && p.plan_through_year > max ? p.plan_through_year : max),
      -Infinity
    );
    const tableEndYear = isFinite(maxPlanYear) ? maxPlanYear : scenario.current_year;

    let hasSS = false, hasPension = false, hasOther = false;
    const rows: Row[] = [];

    for (let year = scenario.current_year; year <= tableEndYear; year++) {
      let ssTotal = 0, pensionTotal = 0, otherTotal = 0;
      for (const stream of streams) {
        if (!stream.amount) continue;
        const start = stream.start_year ?? scenario.current_year;
        const end = stream.end_year;
        if (year < start) continue;
        if (end != null && year > end) continue;

        const yrs = year - start;
        let amt = stream.amount;
        if (stream.has_cola && yrs > 0) {
          let eff = 1;
          if (stream.type === 'ss') {
            eff = simParams.ss_cola_effectiveness?.value ?? 1;
          }
          amt *= Math.pow(1 + cpiRate * eff, yrs);
        }

        if (stream.type === 'ss') { ssTotal += amt; hasSS = true; }
        else if (stream.type === 'pension' || stream.type === 'annuity') { pensionTotal += amt; hasPension = true; }
        else { otherTotal += amt; hasOther = true; }
      }

      const total = ssTotal + pensionTotal + otherTotal;
      if (total > 0) rows.push({ year, ssTotal, pensionTotal, otherTotal, total });
    }

    return { rows, hasSS, hasPension, hasOther };
  }, [scenario]);

  if (!scenario || rows.length === 0) return null;

  return (
    <div className="income-preview">
      <h4 className="income-preview__title">
        Projected Guaranteed Income
        <span className="income-preview__subtitle"> — nominal, pre-tax, with COLA</span>
      </h4>
      <div className="income-preview__table-wrap">
        <table className="income-preview__table">
          <thead>
            <tr>
              <th className="income-preview__th">Year</th>
              {hasSS && <th className="income-preview__th">Social Security</th>}
              {hasPension && <th className="income-preview__th">Pension / Annuity</th>}
              {hasOther && <th className="income-preview__th">Other</th>}
              <th className="income-preview__th income-preview__th--strong">Total / yr</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.year} className={i % 2 === 0 ? 'income-preview__row' : 'income-preview__row income-preview__row--alt'}>
                <td className="income-preview__td">{r.year}</td>
                {hasSS && <td className="income-preview__td">{fmtK(r.ssTotal)}</td>}
                {hasPension && <td className="income-preview__td">{fmtK(r.pensionTotal)}</td>}
                {hasOther && <td className="income-preview__td">{fmtK(r.otherTotal)}</td>}
                <td className="income-preview__td income-preview__td--strong">{fmtK(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface Row {
  year: number;
  ssTotal: number;
  pensionTotal: number;
  otherTotal: number;
  total: number;
}
