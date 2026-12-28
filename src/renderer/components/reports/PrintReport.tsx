import React, { useEffect } from 'react';
import './PrintReport.css';
import { Scenario, SimulationRun, TrialResult } from '../../types/models';
import { OutcomeDistributionChart } from '../results/OutcomeDistributionChart';
import { FailureTimingChart } from '../results/FailureTimingChart';
import { api } from '../../api';

interface PrintReportProps {
  // The print window receives the run enriched with its per-trial rows
  // (export-handlers attaches `trials` to the print-request payload).
  run: SimulationRun & { trials: TrialResult[] };
  scenario: Scenario;
  mode: 'results-only' | 'full-report';
}

export const PrintReport: React.FC<PrintReportProps> = ({ run, scenario, mode }) => {
  const printTriggeredRef = React.useRef(false);

  useEffect(() => {
    if (run && scenario && !printTriggeredRef.current) {
      let retryCount = 0;
      const MAX_RETRIES = 20; // Maximum 20 retries (10 seconds)
      
      // Wait for charts to actually render by checking for their SVG elements
      const checkChartsReady = () => {
        retryCount++;
        const svgElements = document.querySelectorAll('.recharts-wrapper svg');
        
        if (svgElements.length > 0) {
          // Check if charts have actual dimensions AND content
          let allChartsReady = true;
          svgElements.forEach((svg) => {
            const rect = svg.getBoundingClientRect();
            const pathElements = svg.querySelectorAll('path, rect, line, circle');
            
            // Charts now have fixed dimensions, so just check for content
            if (rect.height === 0 || pathElements.length === 0) {
              allChartsReady = false;
            }
          });
          
          if (allChartsReady) {
            // Give extra time for the browser to paint the charts
            setTimeout(() => {
              if (!printTriggeredRef.current) {
                printTriggeredRef.current = true;
                api.doPrint();
              }
            }, 2000);
          } else if (retryCount >= MAX_RETRIES) {
            if (!printTriggeredRef.current) {
              printTriggeredRef.current = true;
              api.doPrint();
            }
          } else {
            setTimeout(checkChartsReady, 500);
          }
        } else {
          // Charts not ready yet, check again
          if (retryCount >= MAX_RETRIES) {
            if (!printTriggeredRef.current) {
              printTriggeredRef.current = true;
              api.doPrint();
            }
          } else {
            setTimeout(checkChartsReady, 500);
          }
        }
      };
      
      // Start checking after a longer initial delay
      setTimeout(checkChartsReady, 2000);
    }
  }, [run, scenario]);

  if (!run || !scenario) {
    return <div>Loading report...</div>;
  }

  const { inputs_snapshot } = run;
  
  // Parse inputs_snapshot to get scenario data
  const parsedInputs = inputs_snapshot ? JSON.parse(inputs_snapshot) : null;
  const currentYear = parsedInputs?.currentYear || new Date().getFullYear();
  const primaryBirthYear = parsedInputs?.persons?.[0]?.birth_date 
    ? new Date(parsedInputs.persons[0].birth_date).getFullYear()
    : currentYear - 65;
  
  // Extract sim_params for Quick Inputs display
  // simParams might be a string or already an object
  let simParams: any = {};
  if (parsedInputs?.simParams) {
    simParams = typeof parsedInputs.simParams === 'string' 
      ? JSON.parse(parsedInputs.simParams) 
      : parsedInputs.simParams;
  }

  
  // Helper to format percentage values
  const formatPercent = (value: number | null | undefined, decimals = 2): string => {
    if (value == null) return 'N/A';
    return `${(value * 100).toFixed(decimals)}%`;
  };
  
  // Helper to format currency
  const formatCurrency = (value: number | null | undefined): string => {
    if (value == null) return 'N/A';
    return `$${value.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
  };
  
  // Helper to get annotated value - handles both annotated objects and direct values
  const getValue = (key: string): any => {
    const item = simParams[key];
    if (item == null) return null;
    // Check if it's an annotated value with {value, note} structure
    if (typeof item === 'object' && 'value' in item) {
      return item.value;
    }
    // Otherwise return the value directly
    return item;
  };

  return (
    <div className="print-report">
      <div className="report-header">
        <h1>Retirement Simulation Report</h1>
        <div className="header-details">
          <div><strong>Scenario:</strong> {scenario.name}</div>
          <div><strong>Run Date:</strong> {new Date(run.ran_at).toLocaleString()}</div>
          <div><strong>Engine:</strong> {run.engine}</div>
        </div>
      </div>

      <div className="quick-inputs-section">
        <h2>Simulation Parameters</h2>
        <div className="params-grid">
          <div className="param-group">
            <h3>Market Returns</h3>
            <div className="param-row">
              <span className="param-label">Equity Mean</span>
              <span className="param-value">{formatPercent(getValue('equity_mean'), 3)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Equity Std Dev</span>
              <span className="param-value">{formatPercent(getValue('equity_stddev'), 2)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Bond Mean</span>
              <span className="param-value">{formatPercent(getValue('bond_mean'), 3)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Bond Std Dev</span>
              <span className="param-value">{formatPercent(getValue('bond_stddev'), 2)}</span>
            </div>
          </div>

          <div className="param-group">
            <h3>Inflation</h3>
            <div className="param-row">
              <span className="param-label">Inflation Mean</span>
              <span className="param-value">{formatPercent(getValue('inflation_mean'), 3)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Inflation Std Dev</span>
              <span className="param-value">{formatPercent(getValue('inflation_stddev'), 2)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Healthcare Inflation</span>
              <span className="param-value">{formatPercent(getValue('healthcare_inflation_rate'), 2)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">SS COLA Effectiveness</span>
              <span className="param-value">{formatPercent(getValue('ss_cola_effectiveness'), 2)}</span>
            </div>
          </div>

          <div className="param-group">
            <h3>Tax & Spending</h3>
            <div className="param-row">
              <span className="param-label">Effective Tax Rate</span>
              <span className="param-value">{formatPercent(getValue('effective_income_tax_rate'), 2)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Spending Flexibility</span>
              <span className="param-value">{formatPercent(getValue('spending_flexibility_pct'), 2)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Healthcare vs CPI</span>
              <span className="param-value">{formatPercent(getValue('healthcare_premium_vs_cpi'), 2)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Cash Reserve Enabled</span>
              <span className="param-value">{getValue('cash_reserve_enabled') ? 'Yes' : 'No'}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Cash Reserve Rate</span>
              <span className="param-value">{formatPercent(getValue('cash_reserve_rate'), 2)}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Starting Cash Reserve</span>
              <span className="param-value">{formatCurrency(getValue('starting_cash_reserve'))}</span>
            </div>
          </div>

          <div className="param-group">
            <h3>Budget Scenario</h3>
            <div className="param-row">
              <span className="param-label">Active Tier</span>
              <span className="param-value">{parsedInputs?.activeBudgetTier || 'N/A'}</span>
            </div>
            <div className="param-row">
              <span className="param-label">Trial Count</span>
              <span className="param-value">{run.trial_count.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="results-section">
        <h2>Simulation Results</h2>
        <div className="summary-metrics">
            <div className="metric">
              <div className="metric-label">Success Rate</div>
              <div className="metric-value">{`${(run.success_rate * 100).toFixed(1)}%`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Median Balance</div>
              <div className="metric-value">{`$${run.median_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Mean Balance</div>
              <div className="metric-value">{`$${run.mean_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">10th Percentile</div>
              <div className="metric-value">{`$${run.p10_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">25th Percentile</div>
              <div className="metric-value">{`$${run.p25_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">75th Percentile</div>
              <div className="metric-value">{`$${run.p75_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">90th Percentile</div>
              <div className="metric-value">{`$${run.p90_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Minimum</div>
              <div className="metric-value">{`$${run.min_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Maximum</div>
              <div className="metric-value">{`$${run.max_balance.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}</div>
            </div>
            <div className="metric">
              <div className="metric-label">Failures</div>
              <div className="metric-value">{`${run.failure_count.toLocaleString()} / ${run.trial_count.toLocaleString()}`}</div>
            </div>
        </div>
        <div className="charts">
            <div className="chart-container">
                <OutcomeDistributionChart run={run} width={700} height={350} />
            </div>
            {run.failure_count > 0 && run.trials && (
              <div className="chart-container">
                  <FailureTimingChart 
                    trials={run.trials}
                    currentYear={currentYear}
                    primaryBirthYear={primaryBirthYear}
                    width={700}
                    height={300}
                  />
              </div>
            )}
        </div>
      </div>

      {mode === 'full-report' && (
        <div className="inputs-section">
          <h2>Input Details</h2>
          
          <div style={{ marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '12pt', marginBottom: '0.5rem', borderBottom: '1px solid #333' }}>General Information</h3>
            <div className="details-grid">
              <div className="detail-item">
                <span className="detail-label">Current Year:</span>
                <span className="detail-value">{parsedInputs?.currentYear || 'N/A'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Household Type:</span>
                <span className="detail-value">{parsedInputs?.householdType || 'N/A'}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Tax Engine:</span>
                <span className="detail-value">{run.tax_engine_id}</span>
              </div>
              <div className="detail-item">
                <span className="detail-label">Active Budget Tier:</span>
                <span className="detail-value">{parsedInputs?.activeBudgetTier || 'N/A'}</span>
              </div>
            </div>
          </div>

          {parsedInputs?.persons && parsedInputs.persons.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '12pt', marginBottom: '0.5rem', borderBottom: '1px solid #333' }}>Persons</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f0f0f0' }}>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'left' }}>Person</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>Birth Year</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>Retirement Year</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>Plan Through Year</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedInputs.persons.map((person: any, idx: number) => {
                    const birthYear = person.birthDate ? new Date(person.birthDate).getFullYear() : 'N/A';
                    return (
                      <tr key={idx}>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>Person {person.slot || idx + 1}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>{birthYear}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>{person.retirementYear || 'N/A'}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>{person.planThroughYear || 'N/A'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Equity Allocation Strategy */}
          <div style={{ marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '12pt', marginBottom: '0.5rem', borderBottom: '1px solid #333' }}>Equity Allocation Strategy</h3>
            <div style={{ fontSize: '9pt', marginBottom: '0.75rem' }}>
              <div style={{ marginBottom: '0.3rem' }}>
                <span style={{ fontWeight: 'bold' }}>Pre-Retirement:</span> {formatPercent(getValue('pre_retirement_equity_alloc'), 1)}
                <br />
                <span style={{ color: '#666', fontSize: '8pt' }}>applies to all accounts during pre-retirement phase</span>
              </div>
              <div style={{ marginBottom: '0.3rem' }}>
                <span style={{ fontWeight: 'bold' }}>Post-Retirement:</span> {formatPercent(getValue('post_retirement_equity_alloc'), 1)} (scenario default)
                <br />
                <span style={{ color: '#666', fontSize: '8pt' }}>used by all accounts unless overridden below; see Simulation Parameters section for source</span>
              </div>
            </div>
          </div>

          {parsedInputs?.accounts && parsedInputs.accounts.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '12pt', marginBottom: '0.5rem', borderBottom: '1px solid #333' }}>Accounts</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f0f0f0' }}>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'left' }}>Account</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'left' }}>Type</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>Balance</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right', whiteSpace: 'nowrap' }}>Equity % (Post-Ret)</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'left' }}>Owner</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedInputs.accounts.map((account: any, idx: number) => {
                    const ownerPerson = parsedInputs.persons?.find((p: any) => p.id === account.personId);
                    const ownerName = ownerPerson ? `Person ${ownerPerson.slot}` : 'N/A';
                    const equityDisplay = account.equityAllocPct !== null
                      ? `${(account.equityAllocPct * 100).toFixed(1)}% (override)`
                      : `— (default)`;
                    return (
                      <tr key={idx}>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>{account.label || account.accountType || 'N/A'}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>{account.accountType || 'N/A'}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                          ${(account.balance || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                          {equityDisplay}
                        </td>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>{ownerName}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {parsedInputs?.incomeStreams && parsedInputs.incomeStreams.length > 0 && (
            <div style={{ marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '12pt', marginBottom: '0.5rem', borderBottom: '1px solid #333' }}>Income Streams</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f0f0f0' }}>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'left' }}>Stream</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'left' }}>Type</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>Annual Amount</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'center' }}>Start</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'center' }}>End</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedInputs.incomeStreams.map((income: any, idx: number) => {
                    const ownerPerson = income.personId ? parsedInputs.persons?.find((p: any) => p.id === income.personId) : null;
                    const label = income.label ? `${income.label}${ownerPerson ? ` (Pers. ${ownerPerson.slot})` : ''}` : `${income.type}${ownerPerson ? ` (Pers. ${ownerPerson.slot})` : ''}`;
                    return (
                      <tr key={idx}>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>{label}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>{income.type || 'N/A'}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                          ${(income.amount || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'center' }}>{income.startYear || 'N/A'}</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'center' }}>{income.endYear || 'N/A'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {parsedInputs && (parsedInputs.baseSpending?.length > 0 || parsedInputs.healthcareSpending?.length > 0) && (
            <div style={{ marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '12pt', marginBottom: '0.5rem', borderBottom: '1px solid #333' }}>Annual Budget ({parsedInputs.activeBudgetTier})</h3>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9pt' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f0f0f0' }}>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'left' }}>Item</th>
                    <th style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>Annual</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedInputs.baseSpending && parsedInputs.baseSpending.length > 0 && (
                    <>
                      <tr style={{ backgroundColor: '#f9f9f9', fontWeight: 'bold' }}>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }} colSpan={2}>Base Spending</td>
                      </tr>
                      {parsedInputs.baseSpending.map((item: any, idx: number) => (
                        <tr key={`base-${idx}`}>
                          <td style={{ border: '1px solid #ddd', padding: '4px', paddingLeft: '8px' }}>{item.name || 'Item'}</td>
                          <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                            ${(item.amount || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </td>
                        </tr>
                      ))}
                      <tr style={{ backgroundColor: '#f0f0f0', fontWeight: 'bold' }}>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>Base Subtotal</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                          ${(parsedInputs.baseSpendingTotal || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    </>
                  )}
                  {parsedInputs.healthcareSpending && parsedInputs.healthcareSpending.length > 0 && (
                    <>
                      <tr style={{ backgroundColor: '#f9f9f9', fontWeight: 'bold' }}>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }} colSpan={2}>Healthcare</td>
                      </tr>
                      {parsedInputs.healthcareSpending.map((item: any, idx: number) => (
                        <tr key={`healthcare-${idx}`}>
                          <td style={{ border: '1px solid #ddd', padding: '4px', paddingLeft: '8px' }}>{item.name || 'Item'}</td>
                          <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                            ${(item.amount || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                          </td>
                        </tr>
                      ))}
                      <tr style={{ backgroundColor: '#f0f0f0', fontWeight: 'bold' }}>
                        <td style={{ border: '1px solid #ddd', padding: '4px' }}>Healthcare Subtotal</td>
                        <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                          ${(parsedInputs.healthcareSpendingTotal || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                        </td>
                      </tr>
                    </>
                  )}
                  <tr style={{ backgroundColor: '#e8e8e8', fontWeight: 'bold', fontSize: '10pt' }}>
                    <td style={{ border: '1px solid #ddd', padding: '4px' }}>Total Annual Budget</td>
                    <td style={{ border: '1px solid #ddd', padding: '4px', textAlign: 'right' }}>
                      ${((parsedInputs.baseSpendingTotal || 0) + (parsedInputs.healthcareSpendingTotal || 0)).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {run.note && (
            <div style={{ marginTop: '1rem' }}>
              <h3 style={{ fontSize: '12pt', marginBottom: '0.5rem', borderBottom: '1px solid #333' }}>Run Note</h3>
              <p style={{ fontSize: '9pt', fontStyle: 'italic', backgroundColor: '#f9f9f9', padding: '0.5rem', border: '1px solid #ddd' }}>
                {run.note}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
