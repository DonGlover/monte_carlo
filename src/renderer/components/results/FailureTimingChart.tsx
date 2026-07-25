// Failure Timing Chart — bar chart of depleted trials by 3-year age range
// Only shown when failure_count > 0

import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import type { TrialResult } from '../../types/models';
import './FailureTimingChart.css';

interface FailureTimingChartProps {
  trials: TrialResult[];
  currentYear: number;
  primaryBirthYear: number;
  width?: number; // Fixed width for print mode
  height?: number; // Fixed height for print mode
}

export function FailureTimingChart({ trials, currentYear, primaryBirthYear, width, height }: FailureTimingChartProps) {
  const data = useMemo(() => {
    const failures = trials.filter(t => t.depleted && t.depletion_year != null);
    if (failures.length === 0) return [];

    // Convert depletion years to ages
    const ages = failures.map(t => t.depletion_year! - primaryBirthYear);

    const minAge = Math.min(...ages);
    const maxAge = Math.max(...ages);

    // Create 3-year bins
    const binStart = Math.floor(minAge / 3) * 3;
    const binEnd = Math.ceil((maxAge + 1) / 3) * 3;
    const bins: { ageRange: string; count: number }[] = [];

    for (let a = binStart; a < binEnd; a += 3) {
      const count = ages.filter(age => age >= a && age < a + 3).length;
      bins.push({
        ageRange: `${a}–${a + 2}`,
        count,
      });
    }

    return bins;
  }, [trials, primaryBirthYear]);

  if (data.length === 0) return null;

  const chartContent = (
    <BarChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 10 }} width={width} height={height}>
      <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
      <XAxis
        dataKey="ageRange"
        tick={{ fontSize: 11 }}
        label={{ value: 'Age Range', position: 'insideBottom', offset: -2, style: { fontSize: 12 } }}
      />
      <YAxis
        tick={{ fontSize: 11 }}
        label={{ value: 'Depleted Trials', angle: -90, position: 'insideLeft', style: { fontSize: 12 } }}
      />
      <Tooltip formatter={(value: any) => [value, 'Failures']} />
      <Bar dataKey="count" fill="#dc3545" name="Failures" radius={[2, 2, 0, 0]} />
    </BarChart>
  );

  return (
    <div className="failure-timing-chart">
      <h3 className="failure-timing-chart__title">Failure Timing (by Age)</h3>
      {width && height ? (
        chartContent
      ) : (
        <ResponsiveContainer width="100%" height={250}>
          {chartContent}
        </ResponsiveContainer>
      )}
    </div>
  );
}
