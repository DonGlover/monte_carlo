import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
// --- Simulation Run Controls (moved from RunTab) ---
import type { SimParams } from '../../types/models';
// --- End Simulation Run Controls ---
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
  // --- Simulation run controls ---
  const [engine, setEngine] = useState<'parametric' | 'historical'>('parametric');
  const [note, setNote] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ completedTrials: number; totalTrials: number } | null>(null);
  const [lastRunId, setLastRunId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // --- End simulation run controls ---
  const [runs, setRuns] = useState<SimulationRun[]>([]);
  const [selectedRun, setSelectedRun] = useState<SimulationRun | null>(null);
  const [parametricTrials, setParametricTrials] = useState<TrialResult[] | null>(null);
  const [historicalTrials, setHistoricalTrials] = useState<TrialResult[] | null>(null);
  const [selectedTrials, setSelectedTrials] = useState<TrialResult[] | null>(null);
  const runningRef = useRef(false);
  const lastProgressPctRef = useRef(-1);
  const pendingProgressRef = useRef<{ completedTrials: number; totalTrials: number } | null>(null);
  const progressRafRef = useRef<number | null>(null);
  const skipLoadRunsRef = useRef(false);

  // Build pre-run warnings as derived data instead of effect-driven state.
  const warnings = useMemo(() => {
    if (!scenario) return [] as string[];
    const w: string[] = [];
    const tier = scenario.active_budget_tier;
    const amountKey = `amount_${tier}` as 'amount_targeted' | 'amount_fallback' | 'amount_lean';
    const tierTotal = scenario.budgetItems.reduce((sum, item) => sum + (item[amountKey] ?? 0), 0);
    if (tierTotal === 0) {
      w.push(`Active budget tier "${tier}" has $0 total. The simulation will use $0 base spending.`);
    }
    if (scenario.persons.length === 0) {
      w.push('No persons configured. Add at least one person on the Inputs tab.');
    }
    if (scenario.accounts.length === 0) {
      w.push('No accounts configured. Add at least one account on the Inputs tab.');
    }
    return w;
  }, [scenario]);

  useEffect(() => {
    runningRef.current = running;
    if (!running) {
      lastProgressPctRef.current = -1;
      pendingProgressRef.current = null;
      if (progressRafRef.current !== null) {
        window.cancelAnimationFrame(progressRafRef.current);
        progressRafRef.current = null;
      }
    }
  }, [running]);

  // Listen for progress events (single subscription).
  // Gate updates by percentage change and throttle with RAF to avoid update floods.
  useEffect(() => {
    let updateScheduled = false;

    const flushProgress = () => {
      progressRafRef.current = null;
      updateScheduled = false;
      if (!runningRef.current) return;

      const p = pendingProgressRef.current;
      if (!p) return;

      const pct = p.totalTrials > 0 ? Math.round((p.completedTrials / p.totalTrials) * 100) : 0;
      if (pct !== lastProgressPctRef.current) {
        lastProgressPctRef.current = pct;
        setProgress(p);
      }
    };

    const cleanup = api.onSimulationProgress((p) => {
      if (!runningRef.current) return;
      pendingProgressRef.current = p;

      if (!updateScheduled) {
        updateScheduled = true;
        progressRafRef.current = window.requestAnimationFrame(flushProgress);
      }
    });

    return () => {
      cleanup();
      updateScheduled = false;
      if (progressRafRef.current !== null) {
        window.cancelAnimationFrame(progressRafRef.current);
        progressRafRef.current = null;
      }
    };
  }, []);

  const handleRun = useCallback(async () => {
    if (!scenario) return;
    setRunning(true);
    runningRef.current = true;
    lastProgressPctRef.current = -1;
    pendingProgressRef.current = null;
    setError(null);
    setProgress(null);
    setLastRunId(null);
    try {
      const runId = await api.simulationRun(scenario.id, engine, note || null);
      // Refresh runs list
      const updated = await api.simulationRuns(scenario.id);
      // Skip the auto-load effect to avoid cascading updates
      skipLoadRunsRef.current = true;
      setLastRunId(runId);
      setRuns(updated);
      if (updated.length > 0) {
        setSelectedRun(updated[0]);
      }
    } catch (err) {
      setError((err && (err as any).message) || 'Simulation failed');
    } finally {
      // Batch final state updates
      setRunning(false);
      setProgress(null);
      runningRef.current = false;
      pendingProgressRef.current = null;
    }
  }, [scenario, engine, note]);

  // --- End simulation run controls ---

  // Load runs when scenario changes (but not during running or right after manual update)
  useEffect(() => {
    if (!scenario || running || skipLoadRunsRef.current) {
      skipLoadRunsRef.current = false;
      return;
    }

    const loadRuns = async () => {
      const data = await api.simulationRuns(scenario.id);
      setRuns(data);
      setSelectedRun(prev => {
        if (data.length === 0) return null;
        if (prev && data.some(run => run.id === prev.id)) {
          const same = data.find(run => run.id === prev.id);
          return same ?? data[0];
        }
        return data[0];
      });
    };

    loadRuns();
  }, [scenario, running]);

  // Load trial data for the latest run of each engine type (for outcome distribution)
  useEffect(() => {
    if (!runs.length) {
      setParametricTrials(null);
      setHistoricalTrials(null);
      return;
    }

    const latestP = runs.find(r => r.engine === 'parametric');
    const latestH = runs.find(r => r.engine === 'historical');
    let cancelled = false;

    if (latestP) {
      api.simulationTrials(latestP.id).then((trials) => {
        if (!cancelled) setParametricTrials(trials);
      });
    } else {
      setParametricTrials(null);
    }
    if (latestH) {
      api.simulationTrials(latestH.id).then((trials) => {
        if (!cancelled) setHistoricalTrials(trials);
      });
    } else {
      setHistoricalTrials(null);
    }

    return () => {
      cancelled = true;
    };
  }, [runs]);

  // Load trial data for the selected run (for failure timing)
  useEffect(() => {
    if (!selectedRun) {
      setSelectedTrials(null);
      return;
    }

    let cancelled = false;
    api.simulationTrials(selectedRun.id).then((trials) => {
      if (!cancelled) setSelectedTrials(trials);
    });

    return () => {
      cancelled = true;
    };
  }, [selectedRun?.id]);

  if (!scenario) return null;


  // Side-by-side: latest run of each engine type
  const latestParametric = runs.find(r => r.engine === 'parametric') ?? null;
  const latestHistorical = runs.find(r => r.engine === 'historical') ?? null;
  const hasBothEngines = latestParametric !== null && latestHistorical !== null;

  const handleDeleteRun = async (runId: number) => {
    if (!window.confirm('Delete this simulation run and all its trial results? This cannot be undone.')) return;
    await api.simulationDeleteRun(runId);
    if (scenario) {
      const data = await api.simulationRuns(scenario.id);
      setRuns(data);
      setSelectedRun(data.length > 1 ? data.find(r => r.id !== runId) ?? null : null);
    }
  };

  const handlePrint = async (mode: 'results-only' | 'full-report') => {
    if (!selectedRun || !scenario) return;
    try {
      await api.exportPdf(selectedRun.id, mode);
    } catch (err) {
      console.error('Failed to export PDF:', err);
      alert('Failed to export PDF. See console for details.');
    }
  };

  // --- Simulation run controls UI ---
  const simParams: SimParams = typeof scenario.sim_params === 'string' ? JSON.parse(scenario.sim_params) : scenario.sim_params;
  const trialCount = simParams.trial_count;
  const progressPct = progress ? Math.round((progress.completedTrials / progress.totalTrials) * 100) : 0;

  return (
    <div className="results-tab">
      <h2 className="results-tab__title">Results</h2>

      {/* --- Run Simulation Controls --- */}
      <div className="results-tab__run-controls">
        <h3>Run Simulation</h3>
        {warnings.length > 0 && (
          <div className="results-tab__warning-box">
            {warnings.map((w, i) => (
              <div key={i} className="results-tab__warning-item">⚠ {w}</div>
            ))}
          </div>
        )}
        <div className="results-tab__run-row results-tab__run-row--double">
          <div className="results-tab__run-col">
            <label>Engine</label>
            <select value={engine} onChange={e => setEngine(e.target.value as 'parametric' | 'historical')} disabled={running}>
              <option value="parametric">Parametric</option>
              <option value="historical">Historical Bootstrap</option>
            </select>
          </div>
          <div className="results-tab__run-col">
            <label>Run Note (optional)</label>
            <input type="text" value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Baseline, Higher equity, etc." disabled={running} />
          </div>
        </div>
        <div className="results-tab__run-row results-tab__run-row--double">
          <div className="results-tab__run-col">
            <label>Trials</label>
            <span>{trialCount?.toLocaleString?.() ?? ''}</span>
          </div>
          <div className="results-tab__run-col">
            <button className={`results-tab__run-button${running ? ' results-tab__button--disabled' : ''}`} onClick={handleRun} disabled={running}>
              {running ? 'Running...' : 'Run Simulation'}
            </button>
          </div>
        </div>
        {running && progress && (
          <div className="results-tab__progress-container">
            <progress className="results-tab__progress" max={100} value={progressPct} />
            <span className="results-tab__progress-text">
              {progress.completedTrials.toLocaleString()} / {progress.totalTrials.toLocaleString()} trials ({progressPct}%)
            </span>
          </div>
        )}
        {error && (
          <div className="results-tab__error-box">{error}</div>
        )}
        {lastRunId && !running && (
          <div className="results-tab__success-box">
            Simulation complete. Run #{lastRunId} saved. View results below.
          </div>
        )}
      </div>
      {/* --- End Run Simulation Controls --- */}

      <QuickInputsPanel />

      {runs.length === 0 ? (
        <p className="results-tab__empty-text">No simulation runs yet. Use the controls above to execute a simulation.</p>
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
          <div className="results-tab__actions">
            <button className="results-tab__action-btn" onClick={() => handlePrint('results-only')} disabled={!selectedRun}>Print Summary Report</button>
            <button className="results-tab__action-btn" onClick={() => handlePrint('full-report')} disabled={!selectedRun}>Print Full Report</button>
          </div>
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
