
import { useState, useEffect, useRef, useCallback } from 'react';
import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { ScenarioListItem } from '../../types/models';
import { ResetModal } from './ResetModal';
import { ImportModal } from './ImportModal';


interface ContextMenuState {
  scenario: ScenarioListItem;
  x: number;
  y: number;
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
    setContextMenu({ scenario, x: e.clientX, y: e.clientY });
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
      <aside style={styles.sidebar}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div style={styles.appName}>Monte Carlo</div>
          <div style={styles.sectionLabel}>Scenarios</div>
          <div style={styles.scenarioList}>
            {state.scenarios.length === 0 && (
              <div style={styles.emptyState}>
                <p style={styles.emptyText}>No scenarios yet.</p>
                <button style={styles.emptyBtn} onClick={onCreateScenario}>+ New Scenario</button>
                <button style={styles.emptyBtn} onClick={() => setShowImport(true)}>Import from File</button>
              </div>
            )}
            {state.scenarios.map(s => (
              <div
                key={s.id}
                style={{
                  ...styles.card,
                  background: state.activeScenarioId === s.id ? '#e8f0fe' : '#fff',
                  borderColor: state.activeScenarioId === s.id ? '#4285f4' : '#e0e0e0',
                }}
                onClick={() => handleSelect(s.id)}
                onContextMenu={e => handleContextMenu(e, s)}
              >
                {renameTarget && renameTarget.id === s.id ? (
                  <input
                    ref={renameInputRef}
                    style={{ ...styles.cardName, width: '90%', fontSize: 13, padding: '2px 4px' }}
                    value={renameValue}
                    onChange={e => setRenameValue(e.target.value)}
                    onBlur={handleRenameConfirm}
                    onKeyDown={handleRenameKeyDown}
                    maxLength={64}
                  />
                ) : (
                  <div style={styles.cardName}>{s.name}</div>
                )}
                {s.last_success_rate != null && (
                  <span style={{ ...styles.badge, background: badgeColor(s.last_success_rate) }}>
                    {(s.last_success_rate * 100).toFixed(0)}%
                  </span>
                )}
                {s.last_run_at && (
                  <div style={styles.cardDate}>{new Date(s.last_run_at).toLocaleDateString()}</div>
                )}
              </div>
            ))}
          </div>
        </div>
        <div style={styles.sidebarFooter}>
          <button style={styles.btnPrimary} onClick={onCreateScenario}>+ New Scenario</button>
          <hr style={styles.divider} />
          <button style={styles.btnMuted} onClick={() => setShowImport(true)}>Import from File</button>
          <button style={styles.btnDanger} onClick={() => setShowReset(true)}>Reset Application</button>
        </div>
      </aside>

      {/* Right-click context menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          style={{
            ...styles.contextMenu,
            top: contextMenu.y,
            left: contextMenu.x,
          }}
          onClick={e => e.stopPropagation()}
        >
          <div
            style={styles.contextItem}
            onMouseEnter={e => (e.currentTarget.style.background = '#f5f5f5')}
            onMouseLeave={e => (e.currentTarget.style.background = '')}
            onClick={() => handleDuplicate(contextMenu.scenario)}
          >
            Duplicate
          </div>
          <div
            style={styles.contextItem}
            onMouseEnter={e => (e.currentTarget.style.background = '#f5f5f5')}
            onMouseLeave={e => (e.currentTarget.style.background = '')}
            onClick={() => handleRenameClick(contextMenu.scenario)}
          >
            Rename
          </div>
          <div
            style={{ ...styles.contextItem, color: '#ea4335' }}
            onMouseEnter={e => (e.currentTarget.style.background = '#fff5f5')}
            onMouseLeave={e => (e.currentTarget.style.background = '')}
            onClick={() => handleDeleteClick(contextMenu.scenario)}
          >
            Delete
          </div>
        </div>
      )}

      {/* Delete confirmation dialog */}
      {deleteTarget && (
        <div style={overlayStyle} onClick={() => setDeleteTarget(null)}>
          <div style={dialogStyle} onClick={e => e.stopPropagation()}>
            <h3 style={dialogTitle}>Delete Scenario?</h3>
            <p style={dialogBody}>
              Delete <strong>"{deleteTarget.name}"</strong>? This removes all runs,
              results, and inputs. This cannot be undone.
            </p>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button style={btnCancel} onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button style={btnDeleteConfirm} onClick={handleDeleteConfirm}>Delete</button>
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

function badgeColor(rate: number): string {
  if (rate >= 0.95) return '#34a853';
  if (rate >= 0.85) return '#fbbc04';
  return '#ea4335';
}

const styles: Record<string, React.CSSProperties> = {
  sidebar: {
    width: 240,
    minWidth: 240,
    height: '100vh',
    background: '#f8f9fa',
    borderRight: '1px solid #e0e0e0',
    display: 'flex',
    flexDirection: 'column',
    padding: '16px 12px 16px 12px',
    gap: 0,
    flexShrink: 0,
    boxSizing: 'border-box',
  },
  appName: {
    fontSize: 18,
    fontWeight: 700,
    color: '#1a1a2e',
    marginBottom: 12,
    letterSpacing: '-0.5px',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: 600,
    color: '#888',
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    marginBottom: 4,
  },
  scenarioList: {
    flex: 1,
    minHeight: 0,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 6,
    marginBottom: 8,
  },
  sidebarFooter: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    paddingTop: 8,
    borderTop: '1px solid #e0e0e0',
    background: '#f8f9fa',
    position: 'sticky',
    bottom: 0,
    zIndex: 1,
  },
  empty: { fontSize: 13, color: '#aaa', padding: '8px 0' },
  emptyState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    padding: '20px 8px',
    gap: 8,
  },
  emptyText: { fontSize: 13, color: '#aaa', margin: 0 },
  emptyBtn: {
    width: '100%',
    padding: '7px 10px',
    fontSize: 12,
    fontWeight: 600,
    border: '1px solid #4285f4',
    borderRadius: 6,
    background: '#fff',
    color: '#4285f4',
    cursor: 'pointer',
  },
  card: {
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid #e0e0e0',
    cursor: 'pointer',
    transition: 'background 0.1s',
    position: 'relative',
    userSelect: 'none',
  },
  cardName: { fontSize: 13, fontWeight: 600, color: '#333' },
  cardDate: { fontSize: 11, color: '#999', marginTop: 2 },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    fontSize: 11,
    fontWeight: 700,
    color: '#fff',
    padding: '1px 6px',
    borderRadius: 10,
  },
  btnPrimary: {
    background: '#4285f4',
    color: '#fff',
    border: 'none',
    borderRadius: 6,
    padding: '8px 12px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  divider: { border: 'none', borderTop: '1px solid #e0e0e0', margin: '4px 0' },
  btnMuted: {
    background: 'none',
    border: '1px solid #ccc',
    borderRadius: 6,
    padding: '7px 12px',
    fontSize: 13,
    color: '#555',
    cursor: 'pointer',
  },
  btnDanger: {
    background: 'none',
    border: '1px solid #ea4335',
    borderRadius: 6,
    padding: '7px 12px',
    fontSize: 13,
    color: '#ea4335',
    cursor: 'pointer',
  },
  contextMenu: {
    position: 'fixed',
    background: '#fff',
    border: '1px solid #e0e0e0',
    borderRadius: 6,
    boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
    zIndex: 1500,
    minWidth: 130,
    overflow: 'hidden',
  },
  contextItem: {
    padding: '9px 16px',
    fontSize: 13,
    cursor: 'pointer',
    color: '#333',
  },
};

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
  width: 380,
  boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
};

const dialogTitle: React.CSSProperties = { margin: '0 0 10px', fontSize: 16, fontWeight: 700 };
const dialogBody: React.CSSProperties = { margin: 0, fontSize: 13, color: '#555', lineHeight: 1.5 };

const btnCancel: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  border: '1px solid #ccc',
  borderRadius: 4,
  background: '#fff',
  cursor: 'pointer',
};

const btnDeleteConfirm: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  border: 'none',
  borderRadius: 4,
  background: '#ea4335',
  color: '#fff',
  fontWeight: 600,
  cursor: 'pointer',
};
