import { useMemo } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import type { SimParams } from '../../types/models';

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
    <div style={styles.container}>
      <h4 style={styles.title}>
        Projected Guaranteed Income
        <span style={styles.subtitle}> — nominal, pre-tax, with COLA</span>
      </h4>
      <div style={styles.tableWrap}>
        <table style={styles.table}>
          <thead>
            <tr>
              <th style={styles.th}>Year</th>
              {hasSS && <th style={styles.th}>Social Security</th>}
              {hasPension && <th style={styles.th}>Pension / Annuity</th>}
              {hasOther && <th style={styles.th}>Other</th>}
              <th style={{ ...styles.th, fontWeight: 700 }}>Total / yr</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.year} style={{ background: i % 2 === 0 ? '#fff' : '#f9f9f9' }}>
                <td style={styles.td}>{r.year}</td>
                {hasSS && <td style={styles.td}>{fmtK(r.ssTotal)}</td>}
                {hasPension && <td style={styles.td}>{fmtK(r.pensionTotal)}</td>}
                {hasOther && <td style={styles.td}>{fmtK(r.otherTotal)}</td>}
                <td style={{ ...styles.td, fontWeight: 600 }}>{fmtK(r.total)}</td>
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

const styles: Record<string, React.CSSProperties> = {
  container: {
    marginTop: 24,
    marginBottom: 8,
    padding: '16px 0 0',
    borderTop: '1px solid #e0e0e0',
  },
  title: {
    fontSize: 14,
    fontWeight: 600,
    color: '#333',
    margin: '0 0 10px',
  },
  subtitle: {
    fontWeight: 400,
    fontSize: 12,
    color: '#888',
  },
  tableWrap: {
    maxHeight: 220,
    overflowY: 'auto',
    border: '1px solid #e8e8e8',
    borderRadius: 6,
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: 13,
  },
  th: {
    padding: '7px 12px',
    textAlign: 'left',
    fontWeight: 600,
    fontSize: 12,
    color: '#555',
    background: '#f5f5f5',
    borderBottom: '1px solid #e0e0e0',
    position: 'sticky' as const,
    top: 0,
  },
  td: {
    padding: '5px 12px',
    color: '#333',
    borderBottom: '1px solid #f0f0f0',
  },
};
