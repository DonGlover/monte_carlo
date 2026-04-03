import { useState, useEffect, useCallback } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { SimParams, SimulationRun } from '../../types/models';
import { TimeSeriesChart } from '../results/TimeSeriesChart';
import type { YearSnapshotData } from '../results/TimeSeriesChart';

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
    <div style={styles.container}>
      <h2 style={styles.title}>Run Simulation</h2>

      {/* Warnings */}
      {warnings.length > 0 && (
        <div style={styles.warningBox}>
          {warnings.map((w, i) => (
            <div key={i} style={styles.warningItem}>⚠ {w}</div>
          ))}
        </div>
      )}

      {/* Engine selector */}
      <div style={styles.field}>
        <label style={styles.label}>Engine</label>
        <select
          style={styles.select}
          value={engine}
          onChange={e => setEngine(e.target.value as 'parametric' | 'historical')}
          disabled={running}
        >
          <option value="parametric">Parametric</option>
          <option value="historical">Historical Bootstrap</option>
        </select>
      </div>

      {/* Trial count display */}
      <div style={styles.field}>
        <label style={styles.label}>Trials</label>
        <span style={styles.value}>{trialCount.toLocaleString()}</span>
      </div>

      {/* Note field */}
      <div style={styles.field}>
        <label style={styles.label}>Run Note (optional)</label>
        <input
          style={styles.input}
          type="text"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="e.g. Baseline, Higher equity, etc."
          disabled={running}
        />
      </div>

      {/* Run button */}
      <button
        style={{
          ...styles.runButton,
          ...(running ? styles.runButtonDisabled : {}),
        }}
        onClick={handleRun}
        disabled={running}
      >
        {running ? 'Running...' : 'Run Simulation'}
      </button>

      {/* Progress bar */}
      {running && progress && (
        <div style={styles.progressContainer}>
          <div style={styles.progressTrack}>
            <div
              style={{
                ...styles.progressFill,
                width: `${progressPct}%`,
              }}
            />
          </div>
          <span style={styles.progressText}>
            {progress.completedTrials.toLocaleString()} / {progress.totalTrials.toLocaleString()} trials ({progressPct}%)
          </span>
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={styles.errorBox}>
          {error}
        </div>
      )}

      {/* Success */}
      {lastRunId && !running && (
        <div style={styles.successBox}>
          Simulation complete. Run #{lastRunId} saved. View results on the Results tab.
        </div>
      )}

      {/* Export section */}
      {runs.length > 0 && (
        <div style={styles.exportSection}>
          <div style={styles.exportTitle}>Export</div>
          {runs.length > 1 && (
            <div style={styles.field}>
              <label style={styles.label}>Run</label>
              <select
                style={styles.select}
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
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              style={{ ...styles.exportBtn, ...(exporting ? styles.runButtonDisabled : {}) }}
              onClick={() => handleExport('csv')}
              disabled={exporting || exportRunId === null}
            >
              Export CSV
            </button>
            <button
              style={{ ...styles.exportBtn, ...(exporting ? styles.runButtonDisabled : {}) }}
              onClick={() => handleExport('pdf')}
              disabled={exporting || exportRunId === null}
            >
              {exporting ? 'Exporting…' : 'Export PDF'}
            </button>
          </div>
          {exportMsg && (
            <div style={exportMsg.startsWith('Export failed') ? styles.errorBox : styles.exportMsgBox}>
              {exportMsg}
            </div>
          )}
        </div>
      )}

      {/* Time-series chart */}
      {!running && (        <div style={{ marginTop: 24 }}>
          <button
            style={{
              ...styles.redrawButton,
              ...(drawingTrial ? styles.runButtonDisabled : {}),
            }}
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

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: 24,
    maxWidth: 600,
  },
  title: {
    margin: '0 0 16px',
    fontSize: 20,
    fontWeight: 600,
  },
  warningBox: {
    background: '#fff3cd',
    border: '1px solid #ffc107',
    borderRadius: 6,
    padding: '12px 16px',
    marginBottom: 16,
  },
  warningItem: {
    color: '#856404',
    fontSize: 13,
    marginBottom: 4,
  },
  field: {
    marginBottom: 16,
  },
  label: {
    display: 'block',
    fontSize: 13,
    fontWeight: 500,
    color: '#555',
    marginBottom: 4,
  },
  select: {
    padding: '8px 12px',
    fontSize: 14,
    border: '1px solid #ccc',
    borderRadius: 4,
    width: '100%',
    boxSizing: 'border-box' as const,
  },
  input: {
    padding: '8px 12px',
    fontSize: 14,
    border: '1px solid #ccc',
    borderRadius: 4,
    width: '100%',
    boxSizing: 'border-box' as const,
  },
  value: {
    fontSize: 14,
    fontWeight: 600,
  },
  runButton: {
    padding: '10px 24px',
    fontSize: 15,
    fontWeight: 600,
    color: '#fff',
    background: '#4285f4',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    marginBottom: 16,
  },
  runButtonDisabled: {
    background: '#94b8f0',
    cursor: 'not-allowed',
  },
  progressContainer: {
    marginBottom: 16,
  },
  progressTrack: {
    height: 8,
    background: '#e0e0e0',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 4,
  },
  progressFill: {
    height: '100%',
    background: '#4285f4',
    borderRadius: 4,
    transition: 'width 0.2s',
  },
  progressText: {
    fontSize: 12,
    color: '#666',
  },
  errorBox: {
    background: '#fdecea',
    border: '1px solid #f5c6cb',
    borderRadius: 6,
    padding: '12px 16px',
    color: '#721c24',
    fontSize: 13,
  },
  successBox: {
    background: '#d4edda',
    border: '1px solid #c3e6cb',
    borderRadius: 6,
    padding: '12px 16px',
    color: '#155724',
    fontSize: 13,
  },
  redrawButton: {
    padding: '8px 18px',
    fontSize: 13,
    fontWeight: 600,
    color: '#fff',
    background: '#34a853',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    marginBottom: 12,
  },
  exportSection: {
    marginTop: 24,
    paddingTop: 20,
    borderTop: '1px solid #e0e0e0',
  },
  exportTitle: {
    fontSize: 14,
    fontWeight: 600,
    color: '#333',
    marginBottom: 12,
  },
  exportBtn: {
    padding: '8px 18px',
    fontSize: 13,
    fontWeight: 600,
    color: '#fff',
    background: '#5f6368',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
  },
  exportMsgBox: {
    marginTop: 8,
    fontSize: 12,
    color: '#155724',
    background: '#d4edda',
    border: '1px solid #c3e6cb',
    borderRadius: 4,
    padding: '6px 10px',
    wordBreak: 'break-all' as const,
  },
};
