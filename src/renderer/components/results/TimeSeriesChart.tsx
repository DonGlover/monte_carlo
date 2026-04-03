// Time-Series Chart — single-run visualization
// Lines for: portfolio balance, cash reserve, total income, total spending — by age

import { useMemo } from 'react';
import {
  LineChart, Line, XAxis, YAxis, Tooltip, Legend,
  ResponsiveContainer, CartesianGrid,
} from 'recharts';
import './TimeSeriesChart.css';

export interface YearSnapshotData {
  year: number;
  age: number;
  portfolioBalance: number;
  cashReserve: number;
  totalIncome: number;
  totalSpending: number;
  inflationIndex: number;
}

interface TimeSeriesChartProps {
  snapshots: YearSnapshotData[];
}

function formatAxis(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${Math.round(value)}`;
}

function formatTooltipValue(value: number): string {
  return '$' + Math.round(value).toLocaleString();
}

export function TimeSeriesChart({ snapshots }: TimeSeriesChartProps) {
  const data = useMemo(() => {
    return snapshots.map(s => ({
      age: s.age,
      year: s.year,
      'Portfolio': s.portfolioBalance,
      'Cash Reserve': s.cashReserve,
      'Income': s.totalIncome,
      'Spending': s.totalSpending,
    }));
  }, [snapshots]);

  if (data.length === 0) return null;

  return (
    <div className="time-series-chart">
      <h3 className="time-series-chart__title">Single Trial Path</h3>
      <ResponsiveContainer width="100%" height={350}>
        <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
          <XAxis
            dataKey="age"
            tick={{ fontSize: 11 }}
            label={{ value: 'Age', position: 'insideBottom', offset: -2, style: { fontSize: 12 } }}
          />
          <YAxis
            tick={{ fontSize: 11 }}
            tickFormatter={formatAxis}
          />
          <Tooltip
            formatter={(value: any, name: any) => [formatTooltipValue(value), name]}
            labelFormatter={(age: any) => {
              const item = data.find(d => d.age === age);
              return item ? `Age ${age} (${item.year})` : `Age ${age}`;
            }}
          />
          <Legend />
          <Line type="monotone" dataKey="Portfolio" stroke="#4285f4" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="Cash Reserve" stroke="#fbbc04" strokeWidth={1.5} dot={false} />
          <Line type="monotone" dataKey="Income" stroke="#34a853" strokeWidth={1.5} dot={false} />
          <Line type="monotone" dataKey="Spending" stroke="#ea4335" strokeWidth={1.5} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
