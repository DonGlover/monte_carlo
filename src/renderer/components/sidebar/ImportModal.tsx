import { useState } from 'react';
import { api } from '../../api';
import type { ImportJsonPreview } from '../../api';

interface ImportModalProps {
  onClose: () => void;
  onImported: (scenarioId: number) => void;
}

export function ImportModal({ onClose, onImported }: ImportModalProps) {
  const [preview, setPreview] = useState<ImportJsonPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handlePickFile() {
    setError(null);
    setLoading(true);
    try {
      const result = await api.appImportJson();
      if (result === null) return; // user cancelled dialog
      setPreview(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to read file');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm() {
    setError(null);
    setLoading(true);
    try {
      const { scenarioId } = await api.appImportJsonSave();
      onImported(scenarioId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setLoading(false);
    }
  }

  const fmt = (n: number) =>
    n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={dialogStyle} onClick={e => e.stopPropagation()}>
        <h3 style={titleStyle}>Import from JSON</h3>

        {!preview && (
          <>
            <p style={bodyStyle}>
              Select a scenario JSON file to preview before importing.
            </p>
            {error && <p style={errorStyle}>{error}</p>}
            <div style={footerStyle}>
              <button style={btnCancel} onClick={onClose} disabled={loading}>Cancel</button>
              <button style={btnPrimary} onClick={handlePickFile} disabled={loading}>
                {loading ? 'Reading…' : 'Choose File…'}
              </button>
            </div>
          </>
        )}

        {preview && (
          <>
            <table style={tableStyle}>
              <tbody>
                <tr>
                  <td style={labelCell}>Scenario name</td>
                  <td style={valueCell}>{preview.scenarioName}</td>
                </tr>
                <tr>
                  <td style={labelCell}>Household type</td>
                  <td style={valueCell}>{preview.householdType}</td>
                </tr>
                <tr>
                  <td style={labelCell}>Persons</td>
                  <td style={valueCell}>{preview.personCount}</td>
                </tr>
                <tr>
                  <td style={labelCell}>Accounts</td>
                  <td style={valueCell}>{fmt(preview.accountTotal)} total balance</td>
                </tr>
                <tr>
                  <td style={labelCell}>Income streams</td>
                  <td style={valueCell}>{preview.incomeStreamCount}</td>
                </tr>
                <tr>
                  <td style={labelCell}>Budget items</td>
                  <td style={valueCell}>
                    {preview.budgetItemCount} ({fmt(preview.monthlyBudgetTotal)}/mo targeted)
                  </td>
                </tr>
                <tr>
                  <td style={labelCell}>Stock lots</td>
                  <td style={valueCell}>{preview.stockLotCount}</td>
                </tr>
              </tbody>
            </table>
            {error && <p style={errorStyle}>{error}</p>}
            <div style={footerStyle}>
              <button style={btnCancel} onClick={onClose} disabled={loading}>Cancel</button>
              <button style={btnSecondary} onClick={() => setPreview(null)} disabled={loading}>Back</button>
              <button style={btnPrimary} onClick={handleConfirm} disabled={loading}>
                {loading ? 'Importing…' : 'Import'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1200,
};

const dialogStyle: React.CSSProperties = {
  background: '#fff',
  borderRadius: 8,
  padding: 24,
  width: 420,
  boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
};

const titleStyle: React.CSSProperties = { margin: '0 0 12px', fontSize: 16, fontWeight: 700 };
const bodyStyle: React.CSSProperties = { margin: '0 0 4px', fontSize: 13, color: '#555', lineHeight: 1.5 };
const errorStyle: React.CSSProperties = { margin: '8px 0 0', fontSize: 12, color: '#ea4335' };
const footerStyle: React.CSSProperties = { display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 };

const tableStyle: React.CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 13 };
const labelCell: React.CSSProperties = { padding: '5px 12px 5px 0', color: '#888', whiteSpace: 'nowrap', verticalAlign: 'top' };
const valueCell: React.CSSProperties = { padding: '5px 0', color: '#222', fontWeight: 500 };

const btnBase: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  borderRadius: 4,
  cursor: 'pointer',
};

const btnCancel: React.CSSProperties = {
  ...btnBase,
  border: '1px solid #ccc',
  background: '#fff',
  color: '#555',
};

const btnSecondary: React.CSSProperties = {
  ...btnBase,
  border: '1px solid #ccc',
  background: '#fff',
  color: '#333',
};

const btnPrimary: React.CSSProperties = {
  ...btnBase,
  border: 'none',
  background: '#4285f4',
  color: '#fff',
  fontWeight: 600,
};
