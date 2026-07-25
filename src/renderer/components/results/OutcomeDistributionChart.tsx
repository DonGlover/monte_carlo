// Outcome Distribution Histogram — shows ending balance distribution
// Two series (parametric + historical) when runs of both engine types exist

import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import type { SimulationRun, TrialResult } from '../../types/models';
import './OutcomeDistributionChart.css';

interface OutcomeDistributionChartProps {
  run?: SimulationRun & { trials?: TrialResult[] }; // Optional for print view
  parametricTrials?: TrialResult[] | null;
  historicalTrials?: TrialResult[] | null;
  width?: number; // Fixed width for print mode
  height?: number; // Fixed height for print mode
}

const BIN_COUNT = 30;

function buildBins(
  trials: TrialResult[],
  globalMin: number,
  binWidth: number,
): number[] {
  const counts = new Array(BIN_COUNT).fill(0);
  for (const t of trials) {
    const idx = Math.min(
      Math.floor((t.final_balance - globalMin) / binWidth),
      BIN_COUNT - 1,
    );
    counts[Math.max(0, idx)]++;
  }
  return counts;
}

function formatAxis(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value}`;
}

export function OutcomeDistributionChart({ run, parametricTrials, historicalTrials, width, height }: OutcomeDistributionChartProps) {
  const data = useMemo(() => {
    if (run) {
        // Single run mode for printing
        if (!run.trials) return [];
        const finalBalances = run.trials.map(t => t.final_balance);
        if (finalBalances.length === 0) return [];
        const min = Math.min(...finalBalances);
        const max = Math.max(...finalBalances);
        const range = max - min || 1;
        const binWidth = range / BIN_COUNT;
        const counts = buildBins(run.trials, min, binWidth);
        return Array.from({ length: BIN_COUNT }, (_, i) => ({
            binLabel: formatAxis(min + (i + 0.5) * binWidth),
            binCenter: min + (i + 0.5) * binWidth,
            [run.engine]: counts[i],
        }));
    }

    // Original multi-run logic for main UI
    let globalMin = Infinity;
    let globalMax = -Infinity;
    if (parametricTrials) {
      for (const t of parametricTrials) {
        if (t.final_balance < globalMin) globalMin = t.final_balance;
        if (t.final_balance > globalMax) globalMax = t.final_balance;
      }
    }
    if (historicalTrials) {
      for (const t of historicalTrials) {
        if (t.final_balance < globalMin) globalMin = t.final_balance;
        if (t.final_balance > globalMax) globalMax = t.final_balance;
      }
    }

    if (!isFinite(globalMin)) return [];

    const min = globalMin;
    const max = globalMax;
    const range = max - min || 1;
    const binWidth = range / BIN_COUNT;

    const paramCounts = parametricTrials ? buildBins(parametricTrials, min, binWidth) : null;
    const histCounts = historicalTrials ? buildBins(historicalTrials, min, binWidth) : null;

    return Array.from({ length: BIN_COUNT }, (_, i) => ({
      binLabel: formatAxis(min + (i + 0.5) * binWidth),
      binCenter: min + (i + 0.5) * binWidth,
      ...(paramCounts ? { parametric: paramCounts[i] } : {}),
      ...(histCounts ? { historical: histCounts[i] } : {}),
    }));
  }, [run, parametricTrials, historicalTrials]);

  if (data.length === 0) return null;

  const hasParametric = !!(run?.engine === 'parametric' || (parametricTrials && parametricTrials.length > 0));
  const hasHistorical = !!(run?.engine === 'historical' || (historicalTrials && historicalTrials.length > 0));

  const chartContent = (
    <BarChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 10 }} width={width} height={height}>
      <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
      <XAxis
        dataKey="binLabel"
        tick={{ fontSize: 11 }}
        interval={Math.floor(BIN_COUNT / 6)}
      />
      <YAxis tick={{ fontSize: 11 }} label={{ value: 'Trials', angle: -90, position: 'insideLeft', style: { fontSize: 12 } }} />
      <Tooltip
        formatter={(value: any, name: any) => [value, name === 'parametric' ? 'Parametric' : 'Historical']}
        labelFormatter={(label: any) => `Balance: ${label}`}
      />
      {(hasParametric && hasHistorical && !run) && <Legend />}
      {hasParametric && (
        <Bar dataKey="parametric" fill="#4285f4" opacity={hasHistorical && !run ? 0.7 : 1} name="Parametric" />
      )}
      {hasHistorical && (
        <Bar dataKey="historical" fill="#34a853" opacity={hasParametric && !run ? 0.7 : 1} name="Historical" />
      )}
    </BarChart>
  );

  return (
    <div className="outcome-distribution-chart">
      <h3 className="outcome-distribution-chart__title">Outcome Distribution</h3>
      {width && height ? (
        chartContent
      ) : (
        <ResponsiveContainer width="100%" height={300}>
          {chartContent}
        </ResponsiveContainer>
      )}
    </div>
  );
}
