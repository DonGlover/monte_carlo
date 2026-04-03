import { ipcMain, dialog, BrowserWindow, app } from 'electron';
import fs from 'fs';
import path from 'path';
import { getDb } from '../database/connection';

interface RunRow {
  id: number;
  scenario_id: number;
  engine: string;
  trial_count: number;
  success_rate: number;
  median_balance: number;
  mean_balance: number;
  p10_balance: number;
  p25_balance: number;
  p75_balance: number;
  p90_balance: number;
  min_balance: number;
  max_balance: number;
  failure_count: number;
  median_depletion_year: number | null;
  ran_at: string;
  note: string | null;
}

interface ScenarioRow {
  name: string;
  sim_params: string;
}

interface TrialRow {
  trial_num: number;
  final_balance: number;
  depleted: number;
  depletion_year: number | null;
}

interface BinData {
  label: string;
  count: number;
  barPct: number;
}

function fmtCur(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US');
}

function fmtPct(n: number): string {
  return (n * 100).toFixed(1) + '%';
}

function successColor(rate: number): string {
  if (rate >= 0.95) return '#28a745';
  if (rate >= 0.85) return '#e6a817';
  return '#dc3545';
}

function escHtml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildHistogram(values: number[], numBins: number): BinData[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [{ label: fmtCur(min), count: values.length, barPct: 100 }];

  const binWidth = (max - min) / numBins;
  const counts = new Array<number>(numBins).fill(0);
  for (const v of values) {
    const idx = Math.min(Math.floor((v - min) / binWidth), numBins - 1);
    counts[idx]++;
  }
  const maxCount = Math.max(...counts);
  return counts.map((count, i) => ({
    label: fmtCur(min + i * binWidth),
    count,
    barPct: maxCount > 0 ? (count / maxCount) * 100 : 0,
  }));
}

function getSimParam(simParams: Record<string, unknown>, key: string): string {
  const val = simParams[key];
  if (val !== null && val !== undefined && typeof val === 'object' && 'value' in val) {
    return String((val as { value: unknown }).value);
  }
  return val !== null && val !== undefined ? String(val) : '—';
}

function asPct(raw: string): string {
  const n = parseFloat(raw);
  return isNaN(n) ? raw : `${(n * 100).toFixed(1)}%`;
}

function generateReportHtml(
  scenarioName: string,
  run: RunRow,
  otherRun: RunRow | null,
  bins: BinData[],
  simParams: Record<string, unknown>,
): string {
  const rateColor = successColor(run.success_rate);
  const runDate = new Date(run.ran_at).toLocaleString();

  // Stats rows
  const statsRows = [
    ['Median Balance', fmtCur(run.median_balance)],
    ['Mean Balance', fmtCur(run.mean_balance)],
    ['10th Percentile', fmtCur(run.p10_balance)],
    ['25th Percentile', fmtCur(run.p25_balance)],
    ['75th Percentile', fmtCur(run.p75_balance)],
    ['90th Percentile', fmtCur(run.p90_balance)],
    ['Minimum', fmtCur(run.min_balance)],
    ['Maximum', fmtCur(run.max_balance)],
    ['Failures', `${run.failure_count.toLocaleString()} / ${run.trial_count.toLocaleString()}`],
    ...(run.median_depletion_year ? [['Median Depletion Year', String(run.median_depletion_year)]] : []),
  ].map(([l, v]) =>
    `<tr><td class="sl">${escHtml(l)}</td><td class="sv">${escHtml(v)}</td></tr>`
  ).join('');

  // Engine comparison
  let comparisonBlock = '';
  if (otherRun) {
    const p = run.engine === 'parametric' ? run : otherRun;
    const h = run.engine === 'historical' ? run : otherRun;
    const cRows = [
      ['Success Rate', fmtPct(p.success_rate), fmtPct(h.success_rate)],
      ['Median Balance', fmtCur(p.median_balance), fmtCur(h.median_balance)],
      ['Mean Balance', fmtCur(p.mean_balance), fmtCur(h.mean_balance)],
      ['10th Percentile', fmtCur(p.p10_balance), fmtCur(h.p10_balance)],
      ['90th Percentile', fmtCur(p.p90_balance), fmtCur(h.p90_balance)],
      ['Failures', `${p.failure_count} / ${p.trial_count}`, `${h.failure_count} / ${h.trial_count}`],
    ].map(([l, a, b]) =>
      `<tr><td class="cl">${escHtml(l)}</td><td class="cv">${escHtml(a)}</td><td class="cv">${escHtml(b)}</td></tr>`
    ).join('');

    comparisonBlock = `
    <h2>Engine Comparison</h2>
    <table>
      <thead><tr><th class="th">Metric</th><th class="th th-right">Parametric</th><th class="th th-right">Historical</th></tr></thead>
      <tbody>${cRows}</tbody>
    </table>`;
  }

  // Histogram
  const histBlock = bins.length > 0 ? `
    <h2>Balance Distribution (${escHtml(run.engine)})</h2>
    <div class="hist">
      ${bins.map(b => `
        <div class="bin-row">
          <div class="bin-lbl">${escHtml(b.label)}</div>
          <progress class="bin-track" max="100" value="${Math.max(b.barPct, 1)}"></progress>
          <div class="bin-cnt">${b.count}</div>
        </div>`).join('')}
    </div>` : '';

  // Key inputs
  const inputRows = [
    ['Equity Return (mean)', asPct(getSimParam(simParams, 'equity_mean'))],
    ['Bond Return (mean)', asPct(getSimParam(simParams, 'bond_mean'))],
    ['Inflation (mean)', asPct(getSimParam(simParams, 'inflation_mean'))],
    ['Healthcare Inflation', asPct(getSimParam(simParams, 'healthcare_inflation_rate'))],
    ['Effective Tax Rate', asPct(getSimParam(simParams, 'effective_income_tax_rate'))],
    ['Spending Flexibility', asPct(getSimParam(simParams, 'spending_flexibility_pct'))],
    ['Withdrawal Order', getSimParam(simParams, 'withdrawal_order')],
    ['Trial Count', getSimParam(simParams, 'trial_count')],
  ].map(([l, v]) =>
    `<tr><td class="sl">${escHtml(l)}</td><td class="sv">${escHtml(String(v))}</td></tr>`
  ).join('');

  const noteHtml = run.note
    ? `<p class="run-note">Note: ${escHtml(run.note)}</p>`
    : '';

  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, Helvetica, Arial, sans-serif; font-size: 12px; color: #1a1a2e; background: #fff; }
.page { padding: 40px 48px; }
h1 { font-size: 22px; font-weight: 700; margin-bottom: 3px; }
h2 { font-size: 13px; font-weight: 700; margin: 24px 0 8px; border-bottom: 1px solid #e0e0e0; padding-bottom: 4px; color: #333; text-transform: uppercase; letter-spacing: 0.05em; }
.meta { color: #666; font-size: 11px; margin-bottom: 3px; }
.run-note { color: #555; font-size: 11px; font-style: italic; margin-bottom: 4px; }
.rate-block { display: flex; align-items: baseline; gap: 10px; margin: 14px 0 20px; }
.rate-num { font-size: 40px; font-weight: 700; color: ${rateColor}; line-height: 1; }
.rate-lbl { font-size: 13px; color: #666; }
table { width: 100%; border-collapse: collapse; }
.sl { padding: 5px 12px 5px 0; color: #555; width: 55%; border-bottom: 1px solid #f0f0f0; }
.sv { padding: 5px 0; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; border-bottom: 1px solid #f0f0f0; }
.th { padding: 6px 0; color: #666; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 2px solid #e0e0e0; font-weight: 600; }
.th-right { text-align: right; }
.cl { padding: 5px 12px 5px 0; color: #555; border-bottom: 1px solid #f0f0f0; }
.cv { padding: 5px 0; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; border-bottom: 1px solid #f0f0f0; }
.hist { margin-top: 4px; }
.bin-row { display: flex; align-items: center; gap: 8px; margin-bottom: 3px; }
.bin-lbl { width: 74px; font-size: 10px; color: #666; text-align: right; white-space: nowrap; flex-shrink: 0; }
.bin-track { flex: 1; height: 13px; background: #f0f0f0; border-radius: 2px; overflow: hidden; appearance: none; -webkit-appearance: none; }
.bin-track::-webkit-progress-bar { background: #f0f0f0; border-radius: 2px; }
.bin-track::-webkit-progress-value { background: #4285f4; border-radius: 2px; }
.bin-track::-moz-progress-bar { background: #4285f4; border-radius: 2px; }
.bin-cnt { width: 30px; font-size: 10px; color: #666; text-align: right; flex-shrink: 0; }
.footer { margin-top: 32px; padding-top: 8px; border-top: 1px solid #e0e0e0; color: #aaa; font-size: 10px; }
</style></head><body>
<div class="page">
  <h1>${escHtml(scenarioName)}</h1>
  <p class="meta">Run #${run.id} &nbsp;|&nbsp; ${escHtml(runDate)} &nbsp;|&nbsp; ${escHtml(run.engine)} engine &nbsp;|&nbsp; ${run.trial_count.toLocaleString()} trials</p>
  ${noteHtml}
  <div class="rate-block">
    <span class="rate-num">${escHtml(fmtPct(run.success_rate))}</span>
    <span class="rate-lbl">Success Rate</span>
  </div>

  <h2>Statistics</h2>
  <table><tbody>${statsRows}</tbody></table>
  ${comparisonBlock}
  ${histBlock}

  <h2>Key Inputs</h2>
  <table><tbody>${inputRows}</tbody></table>

  <p class="footer">Generated by Monte Carlo Retirement Simulator &nbsp;|&nbsp; ${escHtml(new Date().toLocaleString())}</p>
</div>
</body></html>`;
}

export function registerExportHandlers(): void {
  ipcMain.handle('export:csv', async (_event, runId: number) => {
    const db = getDb();
    const trials = db.prepare(
      'SELECT trial_num, final_balance, depleted, depletion_year FROM trial_results WHERE run_id = ? ORDER BY trial_num'
    ).all(runId) as TrialRow[];

    if (trials.length === 0) throw new Error('No trial data for this run');

    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Export CSV',
      defaultPath: `simulation-run-${runId}.csv`,
      filters: [{ name: 'CSV Files', extensions: ['csv'] }],
    });
    if (canceled || !filePath) return null;

    const header = 'trial_num,final_balance,depleted,depletion_year\n';
    const rows = trials
      .map(t => `${t.trial_num},${t.final_balance},${t.depleted},${t.depletion_year ?? ''}`)
      .join('\n');
    fs.writeFileSync(filePath, header + rows, 'utf-8');
    return { filePath };
  });

  ipcMain.handle('export:pdf', async (_event, runId: number) => {
    const db = getDb();
    const run = db.prepare('SELECT * FROM simulation_runs WHERE id = ?').get(runId) as RunRow | undefined;
    if (!run) throw new Error('Run not found');

    const scenario = db.prepare('SELECT name, sim_params FROM scenarios WHERE id = ?')
      .get(run.scenario_id) as ScenarioRow;

    const trials = db.prepare(
      'SELECT final_balance, depleted, depletion_year FROM trial_results WHERE run_id = ? ORDER BY final_balance'
    ).all(runId) as TrialRow[];

    const otherEngine = run.engine === 'parametric' ? 'historical' : 'parametric';
    const otherRun = db.prepare(
      'SELECT * FROM simulation_runs WHERE scenario_id = ? AND engine = ? ORDER BY id DESC LIMIT 1'
    ).get(run.scenario_id, otherEngine) as RunRow | undefined ?? null;

    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Export PDF Report',
      defaultPath: `monte-carlo-report-run-${runId}.pdf`,
      filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    });
    if (canceled || !filePath) return null;

    const bins = buildHistogram(trials.map(t => t.final_balance), 12);
    const simParams = JSON.parse(scenario.sim_params) as Record<string, unknown>;
    const html = generateReportHtml(scenario.name, run, otherRun, bins, simParams);

    // Write HTML to a temp file — loadURL('data:...') with large payloads crashes Chromium's network service
    const tmpPath = path.join(app.getPath('temp'), `mc-report-${runId}-${Date.now()}.html`);
    fs.writeFileSync(tmpPath, html, 'utf-8');

    const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true } });
    try {
      await win.loadFile(tmpPath);
      const pdfBuffer = await win.webContents.printToPDF({ pageSize: 'Letter', printBackground: true });
      fs.writeFileSync(filePath, pdfBuffer);
      return { filePath };
    } finally {
      win.destroy();
      try { fs.unlinkSync(tmpPath); } catch { /* ignore cleanup error */ }
    }
  });
}
