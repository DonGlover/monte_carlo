import { useState, useEffect, useCallback } from 'react';
import { FaTrash } from 'react-icons/fa';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { SimulationRun, TrialResult } from '../../types/models';
import { OutcomeDistributionChart } from '../results/OutcomeDistributionChart';
import { FailureTimingChart } from '../results/FailureTimingChart';
import { QuickInputsPanel } from '../results/QuickInputsPanel';
import './ResultsTab.css';

function formatCurrency(n: number): string {
  return '$' + Math.round(n).toLocaleString();
}

function formatPct(n: number): string {
  return (n * 100).toFixed(1) + '%';
}

function successClass(rate: number): string {
  if (rate >= 0.95) return 'results-tab__text--good';
  if (rate >= 0.85) return 'results-tab__text--warn';
  return 'results-tab__text--bad';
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
    <div className="results-tab">
      <h2 className="results-tab__title">Results</h2>

      <QuickInputsPanel />

      {runs.length === 0 ? (
        <p className="results-tab__empty-text">No simulation runs yet. Go to the Run tab to execute a simulation.</p>
      ) : (
        <>
          {/* Latest run summary */}
          {selectedRun && (
            <div className="results-tab__summary-card">
              <div className="results-tab__summary-header">
                <span className="results-tab__summary-label">Success Rate</span>
                <span className={`results-tab__summary-rate ${successClass(selectedRun.success_rate)}`}>
                  {formatPct(selectedRun.success_rate)}
                </span>
              </div>

              <div className="results-tab__stats-grid">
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
              <h3 className="results-tab__section-title">Engine Comparison (Latest Runs)</h3>
              <div className="results-tab__table-wrapper">
                <table className="results-tab__table">
                  <thead>
                    <tr>
                      <th className="results-tab__th">Metric</th>
                      <th className="results-tab__th">Parametric</th>
                      <th className="results-tab__th">Historical</th>
                    </tr>
                  </thead>
                  <tbody>
                    <ComparisonRow label="Success Rate" a={formatPct(latestParametric!.success_rate)} b={formatPct(latestHistorical!.success_rate)} classA={successClass(latestParametric!.success_rate)} classB={successClass(latestHistorical!.success_rate)} />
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
          <h3 className="results-tab__section-title">Run History</h3>
          <div className="results-tab__table-wrapper">
            <table className="results-tab__table">
              <thead>
                <tr>
                  <th className="results-tab__th">Run</th>
                  <th className="results-tab__th">Date</th>
                  <th className="results-tab__th">Engine</th>
                  <th className="results-tab__th">Trials</th>
                  <th className="results-tab__th">Success</th>
                  <th className="results-tab__th">Median</th>
                  <th className="results-tab__th">Note</th>
                  <th className="results-tab__th"></th>
                </tr>
              </thead>
              <tbody>
                {runs.map(run => (
                  <tr
                    key={run.id}
                    className={`results-tab__tr${selectedRun?.id === run.id ? ' results-tab__tr--selected' : ''}`}
                    onClick={() => setSelectedRun(run)}
                  >
                    <td className="results-tab__td">#{run.id}</td>
                    <td className="results-tab__td">{new Date(run.ran_at).toLocaleString()}</td>
                    <td className="results-tab__td">{run.engine}</td>
                    <td className="results-tab__td-right">{run.trial_count.toLocaleString()}</td>
                    <td className={`results-tab__td-right results-tab__td-right--strong ${successClass(run.success_rate)}`}>
                      {formatPct(run.success_rate)}
                    </td>
                    <td className="results-tab__td-right">{formatCurrency(run.median_balance)}</td>
                    <td className="results-tab__td">{run.note ?? ''}</td>
                    <td className="results-tab__td">
                      <button
                        title="Delete run"
                        className="results-tab__delete-btn"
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
    <div className="results-tab__stat-row">
      <span className="results-tab__stat-label">{label}</span>
      <span className="results-tab__stat-value">{value}</span>
    </div>
  );
}

function ComparisonRow({ label, a, b, classA, classB }: { label: string; a: string; b: string; classA?: string; classB?: string }) {
  return (
    <tr>
      <td className="results-tab__td">{label}</td>
      <td className={`results-tab__td-right${classA ? ` results-tab__td-right--strong ${classA}` : ''}`}>{a}</td>
      <td className={`results-tab__td-right${classB ? ` results-tab__td-right--strong ${classB}` : ''}`}>{b}</td>
    </tr>
  );
}
