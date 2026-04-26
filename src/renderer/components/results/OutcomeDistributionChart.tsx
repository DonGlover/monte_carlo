// Outcome Distribution Histogram — shows ending balance distribution
// Two series (parametric + historical) when runs of both engine types exist

import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import type { TrialResult } from '../../types/models';
import './OutcomeDistributionChart.css';

interface OutcomeDistributionChartProps {
  parametricTrials: TrialResult[] | null;
  historicalTrials: TrialResult[] | null;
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

export function OutcomeDistributionChart({ parametricTrials, historicalTrials }: OutcomeDistributionChartProps) {
  const data = useMemo(() => {
    // Avoid spread/Math.min|max on large arrays — both use Function.apply internally
    // which overflows the call stack at high trial counts (e.g. 500k).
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
  }, [parametricTrials, historicalTrials]);

  if (data.length === 0) return null;

  const hasParametric = parametricTrials !== null && parametricTrials.length > 0;
  const hasHistorical = historicalTrials !== null && historicalTrials.length > 0;

  return (
    <div className="outcome-distribution-chart">
      <h3 className="outcome-distribution-chart__title">Outcome Distribution</h3>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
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
          {(hasParametric && hasHistorical) && <Legend />}
          {hasParametric && (
            <Bar dataKey="parametric" fill="#4285f4" opacity={hasHistorical ? 0.7 : 1} name="Parametric" />
          )}
          {hasHistorical && (
            <Bar dataKey="historical" fill="#34a853" opacity={hasParametric ? 0.7 : 1} name="Historical" />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
