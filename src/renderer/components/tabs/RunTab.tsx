import { useState, useEffect, useCallback } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { SimParams, SimulationRun } from '../../types/models';
import { TimeSeriesChart } from '../results/TimeSeriesChart';
import type { YearSnapshotData } from '../results/TimeSeriesChart';
import './RunTab.css';

export function RunTab() {
  const { state } = useScenario();
  const scenario = state.activeScenario;

  const [engine, setEngine] = useState<'parametric' | 'historical'>('parametric');
  const [note, setNote] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ completedTrials: number; totalTrials: number } | null>(null);
  const [lastRunId, setLastRunId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [timeSeriesData, setTimeSeriesData] = useState<YearSnapshotData[] | null>(null);
  const [drawingTrial, setDrawingTrial] = useState(false);

  // Export state
  const [runs, setRuns] = useState<SimulationRun[]>([]);
  const [exportRunId, setExportRunId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState<string | null>(null);

  // Build pre-run warnings
  useEffect(() => {
    if (!scenario) return;
    const w: string[] = [];

    // Budget tier $0 warning
    const tier = scenario.active_budget_tier;
    const amountKey = `amount_${tier}` as 'amount_targeted' | 'amount_fallback' | 'amount_lean';
    const tierTotal = scenario.budgetItems.reduce((sum, item) => sum + (item[amountKey] ?? 0), 0);
    if (tierTotal === 0) {
      w.push(`Active budget tier "${tier}" has $0 total. The simulation will use $0 base spending.`);
    }

    // No persons
    if (scenario.persons.length === 0) {
      w.push('No persons configured. Add at least one person on the Inputs tab.');
    }

    // No accounts
    if (scenario.accounts.length === 0) {
      w.push('No accounts configured. Add at least one account on the Inputs tab.');
    }

    setWarnings(w);
  }, [scenario]);

  // Listen for progress events
  useEffect(() => {
    if (!running) return;
    const cleanup = api.onSimulationProgress((p) => {
      setProgress(p);
    });
    return cleanup;
  }, [running]);

  const handleDrawTrial = useCallback(async () => {
    if (!scenario) return;
    setDrawingTrial(true);
    try {
      const result = await api.simulationSingleTrial(scenario.id, engine);
      if (result && result.yearSnapshots) {
        setTimeSeriesData(result.yearSnapshots as YearSnapshotData[]);
      }
    } catch {
      // ignore — chart is supplementary
    } finally {
      setDrawingTrial(false);
    }
  }, [scenario, engine]);

  const handleRun = useCallback(async () => {
    if (!scenario) return;
    setRunning(true);
    setError(null);
    setProgress(null);
    setLastRunId(null);

    try {
      const runId = await api.simulationRun(scenario.id, engine, note || null);
      setLastRunId(runId);
      // Refresh runs list for export section
      const updated = await api.simulationRuns(scenario.id);
      setRuns(updated);
      if (updated.length > 0) setExportRunId(updated[0].id);
    } catch (err: any) {
      setError(err?.message ?? 'Simulation failed');
    } finally {
      setRunning(false);
      setProgress(null);
    }
  }, [scenario, engine, note]);

  // Load runs for export section
  useEffect(() => {
    if (!scenario) return;
    api.simulationRuns(scenario.id).then(data => {
      setRuns(data);
      if (data.length > 0) setExportRunId(data[0].id);
    });
  }, [scenario?.id]);

  if (!scenario) return null;

  async function handleExport(type: 'csv' | 'pdf') {
    if (exportRunId === null) return;
    setExporting(true);
    setExportMsg(null);
    try {
      const result = type === 'csv'
        ? await api.exportCsv(exportRunId)
        : await api.exportPdf(exportRunId);
      if (result) {
        setExportMsg(`Saved: ${result.filePath}`);
      }
    } catch (err: unknown) {
      setExportMsg(`Export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setExporting(false);
    }
  }

  const simParams: SimParams = JSON.parse(scenario.sim_params);
  const trialCount = simParams.trial_count;
  const progressPct = progress
    ? Math.round((progress.completedTrials / progress.totalTrials) * 100)
    : 0;

  return (
    <div className="run-tab">
      <h2 className="run-tab__title">Run Simulation</h2>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div className="run-tab__warning-box">
          {warnings.map((w, i) => (
            <div key={i} className="run-tab__warning-item">⚠ {w}</div>
          ))}
        </div>
      )}

      {/* Engine selector */}
      <div className="run-tab__field">
        <label className="run-tab__label">Engine</label>
        <select
          className="run-tab__select"
          value={engine}
          onChange={e => setEngine(e.target.value as 'parametric' | 'historical')}
          disabled={running}
        >
          <option value="parametric">Parametric</option>
          <option value="historical">Historical Bootstrap</option>
        </select>
      </div>

      {/* Trial count display */}
      <div className="run-tab__field">
        <label className="run-tab__label">Trials</label>
        <span className="run-tab__value">{trialCount.toLocaleString()}</span>
      </div>

      {/* Note field */}
      <div className="run-tab__field">
        <label className="run-tab__label">Run Note (optional)</label>
        <input
          className="run-tab__input"
          type="text"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="e.g. Baseline, Higher equity, etc."
          disabled={running}
        />
      </div>

      {/* Run button */}
      <button
        className={`run-tab__run-button${running ? ' run-tab__button--disabled' : ''}`}
        onClick={handleRun}
        disabled={running}
      >
        {running ? 'Running...' : 'Run Simulation'}
      </button>

      {/* Progress bar */}
      {running && progress && (
        <div className="run-tab__progress-container">
          <progress className="run-tab__progress" max={100} value={progressPct} />
          <span className="run-tab__progress-text">
            {progress.completedTrials.toLocaleString()} / {progress.totalTrials.toLocaleString()} trials ({progressPct}%)
          </span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="run-tab__error-box">
          {error}
        </div>
      )}

      {/* Success */}
      {lastRunId && !running && (
        <div className="run-tab__success-box">
          Simulation complete. Run #{lastRunId} saved. View results on the Results tab.
        </div>
      )}

      {/* Export section */}
      {runs.length > 0 && (
        <div className="run-tab__export-section">
          <div className="run-tab__export-title">Export</div>
          {runs.length > 1 && (
            <div className="run-tab__field">
              <label className="run-tab__label">Run</label>
              <select
                className="run-tab__select"
                value={exportRunId ?? ''}
                onChange={e => setExportRunId(Number(e.target.value))}
                disabled={exporting}
              >
                {runs.map(r => (
                  <option key={r.id} value={r.id}>
                    #{r.id} — {r.engine} — {(r.success_rate * 100).toFixed(1)}% ({new Date(r.ran_at).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="run-tab__button-row">
            <button
              className={`run-tab__export-button${exporting ? ' run-tab__button--disabled' : ''}`}
              onClick={() => handleExport('csv')}
              disabled={exporting || exportRunId === null}
            >
              Export CSV
            </button>
            <button
              className={`run-tab__export-button${exporting ? ' run-tab__button--disabled' : ''}`}
              onClick={() => handleExport('pdf')}
              disabled={exporting || exportRunId === null}
            >
              {exporting ? 'Exporting…' : 'Export PDF'}
            </button>
          </div>
          {exportMsg && (
            <div className={exportMsg.startsWith('Export failed') ? 'run-tab__error-box' : 'run-tab__export-msg'}>
              {exportMsg}
            </div>
          )}
        </div>
      )}

      {/* Time-series chart */}
      {!running && (        <div className="run-tab__chart-wrap">
          <button
            className={`run-tab__redraw-button${drawingTrial ? ' run-tab__button--disabled' : ''}`}
            onClick={handleDrawTrial}
            disabled={drawingTrial}
          >
            {drawingTrial ? 'Drawing...' : timeSeriesData ? 'Redraw Random Trial' : 'Draw Random Trial'}
          </button>
          {timeSeriesData && timeSeriesData.length > 0 && (
            <TimeSeriesChart snapshots={timeSeriesData} />
          )}
        </div>
      )}
    </div>
  );
}
