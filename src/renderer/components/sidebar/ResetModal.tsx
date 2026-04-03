import { useState, useRef, useEffect } from 'react';
import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import './ResetModal.css';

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
    <div className="reset-modal__overlay" onClick={status !== 'working' ? onClose : undefined}>
      <div className="reset-modal__dialog" onClick={e => e.stopPropagation()}>
        {status === 'done' ? (
          <>
            <h3 className="reset-modal__title">Reset Complete</h3>
            <p className="reset-modal__body">All data has been cleared. Your backup was saved to:</p>
            <div className="reset-modal__code-path">{backupPath}</div>
            <div className="reset-modal__actions reset-modal__actions--single">
              <button className="reset-modal__btn reset-modal__btn--ok" onClick={onClose}>Close</button>
            </div>
          </>
        ) : (
          <>
            <h3 className="reset-modal__title">Reset Application</h3>
            <p className="reset-modal__body">
              This will permanently delete all scenarios, runs, and inputs.
              A backup of the current database will be saved automatically before wiping.
            </p>
            <p className="reset-modal__confirm-text">
              Type <span className="reset-modal__confirm-token">RESET</span> to confirm:
            </p>
            <input
              ref={inputRef}
              className="reset-modal__input"
              value={confirmText}
              onChange={e => setConfirmText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={status === 'working'}
              placeholder="RESET"
              spellCheck={false}
            />
            {status === 'error' && (
              <div className="reset-modal__error">{errorMsg}</div>
            )}
            <div className="reset-modal__actions">
              <button
                className="reset-modal__btn reset-modal__btn--cancel"
                onClick={onClose}
                disabled={status === 'working'}
              >
                Cancel
              </button>
              <button
                className={`reset-modal__btn reset-modal__btn--danger${confirmText !== 'RESET' || status === 'working' ? ' reset-modal__btn--disabled' : ''}`}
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
