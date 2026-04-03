import { useState } from 'react';
import { api } from '../../api';
import type { ImportJsonPreview } from '../../api';
import './ImportModal.css';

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
    <div className="import-modal__overlay" onClick={onClose}>
      <div className="import-modal__dialog" onClick={e => e.stopPropagation()}>
        <h3 className="import-modal__title">Import from JSON</h3>

        {!preview && (
          <>
            <p className="import-modal__body">
              Select a scenario JSON file to preview before importing.
            </p>
            {error && <p className="import-modal__error">{error}</p>}
            <div className="import-modal__footer">
              <button className="import-modal__btn import-modal__btn--cancel" onClick={onClose} disabled={loading}>Cancel</button>
              <button className="import-modal__btn import-modal__btn--primary" onClick={handlePickFile} disabled={loading}>
                {loading ? 'Reading…' : 'Choose File…'}
              </button>
            </div>
          </>
        )}

        {preview && (
          <>
            <table className="import-modal__table">
              <tbody>
                <tr>
                  <td className="import-modal__label-cell">Scenario name</td>
                  <td className="import-modal__value-cell">{preview.scenarioName}</td>
                </tr>
                <tr>
                  <td className="import-modal__label-cell">Household type</td>
                  <td className="import-modal__value-cell">{preview.householdType}</td>
                </tr>
                <tr>
                  <td className="import-modal__label-cell">Persons</td>
                  <td className="import-modal__value-cell">{preview.personCount}</td>
                </tr>
                <tr>
                  <td className="import-modal__label-cell">Accounts</td>
                  <td className="import-modal__value-cell">{fmt(preview.accountTotal)} total balance</td>
                </tr>
                <tr>
                  <td className="import-modal__label-cell">Income streams</td>
                  <td className="import-modal__value-cell">{preview.incomeStreamCount}</td>
                </tr>
                <tr>
                  <td className="import-modal__label-cell">Budget items</td>
                  <td className="import-modal__value-cell">
                    {preview.budgetItemCount} ({fmt(preview.monthlyBudgetTotal)}/mo targeted)
                  </td>
                </tr>
                <tr>
                  <td className="import-modal__label-cell">Stock lots</td>
                  <td className="import-modal__value-cell">{preview.stockLotCount}</td>
                </tr>
              </tbody>
            </table>
            {error && <p className="import-modal__error">{error}</p>}
            <div className="import-modal__footer">
              <button className="import-modal__btn import-modal__btn--cancel" onClick={onClose} disabled={loading}>Cancel</button>
              <button className="import-modal__btn import-modal__btn--secondary" onClick={() => setPreview(null)} disabled={loading}>Back</button>
              <button className="import-modal__btn import-modal__btn--primary" onClick={handleConfirm} disabled={loading}>
                {loading ? 'Importing…' : 'Import'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
