import { useState, useEffect, useCallback } from 'react';
import { FaTrash } from 'react-icons/fa';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { SimulationRun, TrialResult } from '../../types/models';
import { OutcomeDistributionChart } from '../results/OutcomeDistributionChart';
import { FailureTimingChart } from '../results/FailureTimingChart';
import { QuickInputsPanel } from '../results/QuickInputsPanel';

function formatCurrency(n: number): string {
  return '$' + Math.round(n).toLocaleString();
}

function formatPct(n: number): string {
  return (n * 100).toFixed(1) + '%';
}

function successColor(rate: number): string {
  if (rate >= 0.95) return '#28a745';
  if (rate >= 0.85) return '#ffc107';
  return '#dc3545';
}

export function ResultsTab() {
  const { state } = useScenario();
  const scenario = state.activeScenario;
  const [runs, setRuns] = useState<SimulationRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<SimulationRun | null>(null);
  const [parametricTrials, setParametricTrials] = useState<TrialResult[] | null>(null);
  const [historicalTrials, setHistoricalTrials] = useState<TrialResult[] | null>(null);
  const [selectedTrials, setSelectedTrials] = useState<TrialResult[] | null>(null);

  const loadRuns = useCallback(async () => {
    if (!scenario) return;
    const data = await api.simulationRuns(scenario.id);
    setRuns(data);
    if (data.length > 0) setSelectedRun(data[0]); // most recent
  }, [scenario?.id]);

  useEffect(() => {
    loadRuns();
  }, [loadRuns]);

  // Load trial data for the latest run of each engine type (for outcome distribution)
  useEffect(() => {
    if (!runs.length) return;
    const latestP = runs.find(r => r.engine === 'parametric');
    const latestH = runs.find(r => r.engine === 'historical');

    if (latestP) {
      api.simulationTrials(latestP.id).then(setParametricTrials);
    } else {
      setParametricTrials(null);
    }
    if (latestH) {
      api.simulationTrials(latestH.id).then(setHistoricalTrials);
    } else {
      setHistoricalTrials(null);
    }
  }, [runs]);

  // Load trial data for the selected run (for failure timing)
  useEffect(() => {
    if (!selectedRun) { setSelectedTrials(null); return; }
    api.simulationTrials(selectedRun.id).then(setSelectedTrials);
  }, [selectedRun?.id]);

  if (!scenario) return null;

  // Side-by-side: latest run of each engine type
  const latestParametric = runs.find(r => r.engine === 'parametric') ?? null;
  const latestHistorical = runs.find(r => r.engine === 'historical') ?? null;
  const hasBothEngines = latestParametric !== null && latestHistorical !== null;

  const handleDeleteRun = async (runId: number) => {
    if (!window.confirm('Delete this simulation run and all its trial results? This cannot be undone.')) return;
    await api.simulationDeleteRun(runId);
    await loadRuns();
    // If the deleted run was selected, select the new most recent
    setSelectedRun(runs.length > 1 ? runs.find(r => r.id !== runId) ?? null : null);
  };

  return (
    <div style={styles.container}>
      <h2 style={styles.title}>Results</h2>

      <QuickInputsPanel />

      {runs.length === 0 ? (
        <p style={styles.emptyText}>No simulation runs yet. Go to the Run tab to execute a simulation.</p>
      ) : (
        <>
          {/* Latest run summary */}
          {selectedRun && (
            <div style={styles.summaryCard}>
              <div style={styles.summaryHeader}>
                <span style={styles.summaryLabel}>Success Rate</span>
                <span style={{
                  ...styles.summaryRate,
                  color: successColor(selectedRun.success_rate),
                }}>
                  {formatPct(selectedRun.success_rate)}
                </span>
              </div>

              <div style={styles.statsGrid}>
                <StatRow label="Median Balance" value={formatCurrency(selectedRun.median_balance)} />
                <StatRow label="Mean Balance" value={formatCurrency(selectedRun.mean_balance)} />
                <StatRow label="10th Percentile" value={formatCurrency(selectedRun.p10_balance)} />
                <StatRow label="25th Percentile" value={formatCurrency(selectedRun.p25_balance)} />
                <StatRow label="75th Percentile" value={formatCurrency(selectedRun.p75_balance)} />
                <StatRow label="90th Percentile" value={formatCurrency(selectedRun.p90_balance)} />
                <StatRow label="Minimum" value={formatCurrency(selectedRun.min_balance)} />
                <StatRow label="Maximum" value={formatCurrency(selectedRun.max_balance)} />
                <StatRow label="Failures" value={`${selectedRun.failure_count} / ${selectedRun.trial_count}`} />
                {selectedRun.median_depletion_year && (
                  <StatRow label="Median Depletion Year" value={selectedRun.median_depletion_year} />
                )}
              </div>
            </div>
          )}

          {/* Outcome Distribution Chart */}
          <OutcomeDistributionChart
            parametricTrials={parametricTrials}
            historicalTrials={historicalTrials}
          />

          {/* Failure Timing Chart (only if selected run has failures) */}
          {selectedRun && selectedRun.failure_count > 0 && selectedTrials && scenario.persons.length > 0 && (
            <FailureTimingChart
              trials={selectedTrials}
              currentYear={scenario.current_year}
              primaryBirthYear={scenario.persons[0].birth_date
                ? new Date(scenario.persons[0].birth_date).getFullYear()
                : scenario.current_year - 65}
            />
          )}

          {/* Side-by-side comparison table */}
          {hasBothEngines && (
            <>
              <h3 style={styles.sectionTitle}>Engine Comparison (Latest Runs)</h3>
              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Metric</th>
                      <th style={styles.th}>Parametric</th>
                      <th style={styles.th}>Historical</th>
                    </tr>
                  </thead>
                  <tbody>
                    <ComparisonRow label="Success Rate" a={formatPct(latestParametric!.success_rate)} b={formatPct(latestHistorical!.success_rate)} colorA={successColor(latestParametric!.success_rate)} colorB={successColor(latestHistorical!.success_rate)} />
                    <ComparisonRow label="Median Balance" a={formatCurrency(latestParametric!.median_balance)} b={formatCurrency(latestHistorical!.median_balance)} />
                    <ComparisonRow label="Mean Balance" a={formatCurrency(latestParametric!.mean_balance)} b={formatCurrency(latestHistorical!.mean_balance)} />
                    <ComparisonRow label="10th Percentile" a={formatCurrency(latestParametric!.p10_balance)} b={formatCurrency(latestHistorical!.p10_balance)} />
                    <ComparisonRow label="90th Percentile" a={formatCurrency(latestParametric!.p90_balance)} b={formatCurrency(latestHistorical!.p90_balance)} />
                    <ComparisonRow label="Failures" a={`${latestParametric!.failure_count} / ${latestParametric!.trial_count}`} b={`${latestHistorical!.failure_count} / ${latestHistorical!.trial_count}`} />
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* Run history table */}
          <h3 style={styles.sectionTitle}>Run History</h3>
          <div style={styles.tableWrapper}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Run</th>
                  <th style={styles.th}>Date</th>
                  <th style={styles.th}>Engine</th>
                  <th style={styles.th}>Trials</th>
                  <th style={styles.th}>Success</th>
                  <th style={styles.th}>Median</th>
                  <th style={styles.th}>Note</th>
                  <th style={styles.th}></th>
                </tr>
              </thead>
              <tbody>
                {runs.map(run => (
                  <tr
                    key={run.id}
                    style={{
                      ...styles.tr,
                      ...(selectedRun?.id === run.id ? styles.trSelected : {}),
                    }}
                    onClick={() => setSelectedRun(run)}
                  >
                    <td style={styles.td}>#{run.id}</td>
                    <td style={styles.td}>{new Date(run.ran_at).toLocaleString()}</td>
                    <td style={styles.td}>{run.engine}</td>
                    <td style={styles.tdRight}>{run.trial_count.toLocaleString()}</td>
                    <td style={{ ...styles.tdRight, color: successColor(run.success_rate), fontWeight: 600 }}>
                      {formatPct(run.success_rate)}
                    </td>
                    <td style={styles.tdRight}>{formatCurrency(run.median_balance)}</td>
                    <td style={styles.td}>{run.note ?? ''}</td>
                    <td style={styles.td}>
                      <button
                        title="Delete run"
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b00', padding: 0 }}
                        onClick={e => { e.stopPropagation(); handleDeleteRun(run.id); }}
                      >
                        <FaTrash size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={styles.statRow}>
      <span style={styles.statLabel}>{label}</span>
      <span style={styles.statValue}>{value}</span>
    </div>
  );
}

function ComparisonRow({ label, a, b, colorA, colorB }: { label: string; a: string; b: string; colorA?: string; colorB?: string }) {
  return (
    <tr>
      <td style={styles.td}>{label}</td>
      <td style={{ ...styles.tdRight, color: colorA, fontWeight: colorA ? 600 : undefined }}>{a}</td>
      <td style={{ ...styles.tdRight, color: colorB, fontWeight: colorB ? 600 : undefined }}>{b}</td>
    </tr>
  );
}

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: 24,
  },
  title: {
    margin: '0 0 16px',
    fontSize: 20,
    fontWeight: 600,
  },
  emptyText: {
    color: '#999',
    fontSize: 14,
  },
  summaryCard: {
    background: '#fafafa',
    border: '1px solid #e0e0e0',
    borderRadius: 8,
    padding: 20,
    marginBottom: 24,
  },
  summaryHeader: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 12,
    marginBottom: 16,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#666',
  },
  summaryRate: {
    fontSize: 32,
    fontWeight: 700,
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '8px 24px',
  },
  statRow: {
    display: 'flex',
    justifyContent: 'space-between',
    padding: '4px 0',
    borderBottom: '1px solid #eee',
  },
  statLabel: {
    fontSize: 13,
    color: '#666',
  },
  statValue: {
    fontSize: 13,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 600,
    marginBottom: 8,
  },
  tableWrapper: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: 13,
  },
  th: {
    textAlign: 'left',
    padding: '8px 12px',
    borderBottom: '2px solid #e0e0e0',
    color: '#666',
    fontWeight: 600,
    fontSize: 12,
    textTransform: 'uppercase' as const,
    letterSpacing: 0.5,
  },
  tr: {
    cursor: 'pointer',
  },
  trSelected: {
    background: '#e8f0fe',
  },
  td: {
    padding: '8px 12px',
    borderBottom: '1px solid #eee',
  },
  tdRight: {
    padding: '8px 12px',
    borderBottom: '1px solid #eee',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
  },
};
