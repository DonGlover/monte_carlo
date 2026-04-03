import { useState, useRef, useEffect } from 'react';
import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';

interface ResetModalProps {
  onClose: () => void;
}

/**
 * Spec 7.5: Reset Application modal.
 * User must type "RESET" to confirm. Archives current DB to a timestamped
 * backup file, wipes DB to empty schema, returns backup path.
 */
export function ResetModal({ onClose }: ResetModalProps) {
  const { refreshScenarios, clearScenario } = useScenario();
  const [confirmText, setConfirmText] = useState('');
  const [status, setStatus] = useState<'idle' | 'working' | 'done' | 'error'>('idle');
  const [backupPath, setBackupPath] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  async function handleReset() {
    if (confirmText !== 'RESET') return;
    setStatus('working');
    try {
      const result = await api.appReset();
      setBackupPath(result.backupPath);
      clearScenario();
      await refreshScenarios();
      setStatus('done');
    } catch (err: any) {
      setErrorMsg(err?.message ?? 'Reset failed');
      setStatus('error');
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape' && status !== 'working') onClose();
    if (e.key === 'Enter' && confirmText === 'RESET') handleReset();
  }

  return (
    <div style={overlay} onClick={status !== 'working' ? onClose : undefined}>
      <div style={dialog} onClick={e => e.stopPropagation()}>
        {status === 'done' ? (
          <>
            <h3 style={titleStyle}>Reset Complete</h3>
            <p style={bodyText}>All data has been cleared. Your backup was saved to:</p>
            <div style={codePath}>{backupPath}</div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
              <button style={btnOk} onClick={onClose}>Close</button>
            </div>
          </>
        ) : (
          <>
            <h3 style={titleStyle}>Reset Application</h3>
            <p style={bodyText}>
              This will permanently delete all scenarios, runs, and inputs.
              A backup of the current database will be saved automatically before wiping.
            </p>
            <p style={{ ...bodyText, fontWeight: 600, marginTop: 12 }}>
              Type <span style={{ color: '#ea4335', fontFamily: 'monospace' }}>RESET</span> to confirm:
            </p>
            <input
              ref={inputRef}
              style={confirmInput}
              value={confirmText}
              onChange={e => setConfirmText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={status === 'working'}
              placeholder="RESET"
              spellCheck={false}
            />
            {status === 'error' && (
              <div style={errorBox}>{errorMsg}</div>
            )}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                style={btnCancel}
                onClick={onClose}
                disabled={status === 'working'}
              >
                Cancel
              </button>
              <button
                style={{
                  ...btnDanger,
                  opacity: confirmText !== 'RESET' || status === 'working' ? 0.5 : 1,
                  cursor: confirmText !== 'RESET' || status === 'working' ? 'not-allowed' : 'pointer',
                }}
                onClick={handleReset}
                disabled={confirmText !== 'RESET' || status === 'working'}
              >
                {status === 'working' ? 'Resetting…' : 'Reset'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const overlay: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.5)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1100,
};

const dialog: React.CSSProperties = {
  background: '#fff',
  borderRadius: 8,
  padding: '24px',
  width: 420,
  boxShadow: '0 4px 32px rgba(0,0,0,0.25)',
};

const titleStyle: React.CSSProperties = {
  margin: '0 0 12px',
  fontSize: 17,
  fontWeight: 700,
  color: '#1a1a2e',
};

const bodyText: React.CSSProperties = {
  margin: 0,
  fontSize: 13,
  color: '#555',
  lineHeight: 1.5,
};

const confirmInput: React.CSSProperties = {
  display: 'block',
  width: '100%',
  marginTop: 8,
  padding: '8px 12px',
  fontSize: 14,
  border: '1px solid #ccc',
  borderRadius: 4,
  outline: 'none',
  boxSizing: 'border-box',
  fontFamily: 'monospace',
  letterSpacing: '0.1em',
};

const errorBox: React.CSSProperties = {
  marginTop: 10,
  padding: '8px 12px',
  background: '#fdecea',
  borderRadius: 4,
  color: '#721c24',
  fontSize: 12,
};

const codePath: React.CSSProperties = {
  marginTop: 10,
  padding: '8px 12px',
  background: '#f5f5f5',
  borderRadius: 4,
  fontSize: 11,
  fontFamily: 'monospace',
  wordBreak: 'break-all',
  color: '#333',
};

const btnCancel: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  border: '1px solid #ccc',
  borderRadius: 4,
  background: '#fff',
  cursor: 'pointer',
};

const btnOk: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  border: 'none',
  borderRadius: 4,
  background: '#4285f4',
  color: '#fff',
  cursor: 'pointer',
  fontWeight: 600,
};

const btnDanger: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  border: 'none',
  borderRadius: 4,
  background: '#ea4335',
  color: '#fff',
  fontWeight: 600,
};
