
import { useState, useEffect, useRef, useCallback } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { ScenarioListItem } from '../../types/models';
import { ResetModal } from './ResetModal';
import { ImportModal } from './ImportModal';
import './Sidebar.css';


interface ContextMenuState {
  scenario: ScenarioListItem;
}

interface SidebarProps {
  onCreateScenario: () => void;
  onScenarioSelected?: () => void;
}

export function Sidebar({ onCreateScenario, onScenarioSelected }: SidebarProps) {
  const { state, selectScenario, refreshScenarios, clearScenario } = useScenario();

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ScenarioListItem | null>(null);
  const [showReset, setShowReset] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const contextMenuRef = useRef<HTMLDivElement>(null);

  // Rename logic (restored)
  const [renameTarget, setRenameTarget] = useState<ScenarioListItem | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const renameInputRef = useRef<HTMLInputElement>(null);

  function handleRenameClick(scenario: ScenarioListItem) {
    setContextMenu(null);
    setRenameTarget(scenario);
    setRenameValue(scenario.name);
    setTimeout(() => renameInputRef.current?.focus(), 0);
  }

  async function handleRenameConfirm() {
    if (!renameTarget) return;
    const id = renameTarget.id;
    try {
      const newName = renameValue.trim();
      if (newName && newName !== renameTarget.name) {
        await api.scenarioUpdate(id, { name: newName });
        await refreshScenarios();
      }
      setRenameTarget(null);
    } catch (err) {
      setRenameTarget(null);
    }
  }

  function handleRenameKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') handleRenameConfirm();
    if (e.key === 'Escape') setRenameTarget(null);
  }

  // Close context menu on outside click
  useEffect(() => {
    if (!contextMenu) return;
    function handleClick() { setContextMenu(null); }
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, [contextMenu]);

  function handleContextMenu(e: React.MouseEvent, scenario: ScenarioListItem) {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ scenario });
  }

  async function handleDuplicate(scenario: ScenarioListItem) {
    setContextMenu(null);
    try {
      const newId = await api.scenarioDuplicate(scenario.id);
      await refreshScenarios();
      await selectScenario(newId);
      onScenarioSelected?.();
    } catch (err) {
      console.error('[Sidebar] duplicate failed:', err);
    }
  }

  function handleDeleteClick(scenario: ScenarioListItem) {
    setContextMenu(null);
    setDeleteTarget(scenario);
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    try {
      await api.scenarioDelete(id);
      if (state.activeScenarioId === id) clearScenario();
      await refreshScenarios();
    } catch (err) {
      console.error('[Sidebar] delete failed:', err);
    }
  }

  const handleSelect = useCallback(async (id: number) => {
    await selectScenario(id);
    onScenarioSelected?.();
  }, [selectScenario, onScenarioSelected]);

  async function handleImported(scenarioId: number) {
    setShowImport(false);
    await refreshScenarios();
    await selectScenario(scenarioId);
    onScenarioSelected?.();
  }

  return (
    <>
      <aside className="sidebar">
        <div className="sidebar__content">
          <div className="sidebar__app-name">Monte Carlo</div>
          <div className="sidebar__section-label">Scenarios</div>
          <div className="sidebar__scenario-list">
            {state.scenarios.length === 0 && (
              <div className="sidebar__empty-state">
                <p className="sidebar__empty-text">No scenarios yet.</p>
                <button className="sidebar__empty-btn" onClick={onCreateScenario}>+ New Scenario</button>
                <button className="sidebar__empty-btn" onClick={() => setShowImport(true)}>Import from File</button>
              </div>
            )}
            {state.scenarios.map(s => (
              <div
                key={s.id}
                className={`sidebar__card${state.activeScenarioId === s.id ? ' sidebar__card--active' : ''}`}
                onClick={() => handleSelect(s.id)}
                onContextMenu={e => handleContextMenu(e, s)}
              >
                {renameTarget && renameTarget.id === s.id ? (
                  <input
                    ref={renameInputRef}
                    className="sidebar__card-name-input"
                    value={renameValue}
                    onChange={e => setRenameValue(e.target.value)}
                    onBlur={handleRenameConfirm}
                    onKeyDown={handleRenameKeyDown}
                    maxLength={64}
                  />
                ) : (
                  <div className="sidebar__card-name">{s.name}</div>
                )}
                {s.last_success_rate != null && (
                  <span className={`sidebar__badge ${badgeColorClass(s.last_success_rate)}`}>
                    {(s.last_success_rate * 100).toFixed(0)}%
                  </span>
                )}
                {s.last_run_at && (
                  <div className="sidebar__card-date">{new Date(s.last_run_at).toLocaleDateString()}</div>
                )}
                {contextMenu?.scenario.id === s.id && (
                  <div
                    ref={contextMenuRef}
                    className="sidebar__context-menu sidebar__context-menu--anchored"
                    onClick={e => e.stopPropagation()}
                  >
                    <div
                      className="sidebar__context-item"
                      onClick={() => handleDuplicate(contextMenu.scenario)}
                    >
                      Duplicate
                    </div>
                    <div
                      className="sidebar__context-item"
                      onClick={() => handleRenameClick(contextMenu.scenario)}
                    >
                      Rename
                    </div>
                    <div
                      className="sidebar__context-item sidebar__context-item--danger"
                      onClick={() => handleDeleteClick(contextMenu.scenario)}
                    >
                      Delete
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        <div className="sidebar__footer">
          <button className="sidebar__btn sidebar__btn--primary" onClick={onCreateScenario}>+ New Scenario</button>
          <hr className="sidebar__divider" />
          <button className="sidebar__btn sidebar__btn--muted" onClick={() => setShowImport(true)}>Import from File</button>
          <button className="sidebar__btn sidebar__btn--danger" onClick={() => setShowReset(true)}>Reset Application</button>
        </div>
      </aside>

      {/* Delete confirmation dialog */}
      {deleteTarget && (
        <div className="sidebar__overlay" onClick={() => setDeleteTarget(null)}>
          <div className="sidebar__dialog" onClick={e => e.stopPropagation()}>
            <h3 className="sidebar__dialog-title">Delete Scenario?</h3>
            <p className="sidebar__dialog-body">
              Delete <strong>"{deleteTarget.name}"</strong>? This removes all runs,
              results, and inputs. This cannot be undone.
            </p>
            <div className="sidebar__dialog-actions">
              <button className="sidebar__dialog-btn sidebar__dialog-btn--cancel" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="sidebar__dialog-btn sidebar__dialog-btn--delete" onClick={handleDeleteConfirm}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Reset modal */}
      {showReset && <ResetModal onClose={() => setShowReset(false)} />}

      {/* Import modal */}
      {showImport && <ImportModal onClose={() => setShowImport(false)} onImported={handleImported} />}
    </>
  );
}

function badgeColorClass(rate: number): string {
  if (rate >= 0.95) return 'sidebar__badge--good';
  if (rate >= 0.85) return 'sidebar__badge--warn';
  return 'sidebar__badge--bad';
}
