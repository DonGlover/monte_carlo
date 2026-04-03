import { useState, useRef, useEffect, Component } from 'react';
import type { ReactNode } from 'react';
import { ScenarioProvider, useScenario } from './context/ScenarioContext';
import { Sidebar } from './components/sidebar/Sidebar';
import { InputsTab } from './components/tabs/InputsTab';
import { BudgetTab } from './components/tabs/BudgetTab';
import { StocksTab } from './components/tabs/StocksTab';
import { ResultsTab } from './components/tabs/ResultsTab';
import { RunTab } from './components/tabs/RunTab';
import { api } from './api';

type Tab = 'inputs' | 'budget' | 'stocks' | 'results' | 'run';
const TABS: { key: Tab; label: string }[] = [
  { key: 'inputs', label: 'Inputs' },
  { key: 'budget', label: 'Budget' },
  { key: 'stocks', label: 'Stocks' },
  { key: 'results', label: 'Results' },
  { key: 'run', label: 'Run' },
];

interface ScenarioViewProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
}

function ScenarioView({ activeTab, setActiveTab }: ScenarioViewProps) {
  const { state } = useScenario();

  if (!state.activeScenarioId) {
    return (
      <div style={styles.emptyState}>
        <h2 style={{ color: '#555' }}>No scenario selected</h2>
        <p style={{ color: '#999' }}>Select a scenario from the sidebar or create a new one.</p>
      </div>
    );
  }

  return (
    <div style={styles.scenarioView}>
      <div style={styles.tabBar}>
        {TABS.map(tab => (
          <button
            key={tab.key}
            style={{
              ...styles.tabBtn,
              ...(activeTab === tab.key ? styles.tabBtnActive : {}),
            }}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div style={styles.tabContent}>
        {activeTab === 'inputs' && <InputsTab />}
        {activeTab === 'budget' && (
          <ErrorBoundary>
            <BudgetTab />
          </ErrorBoundary>
        )}
        {activeTab === 'stocks' && (
          <ErrorBoundary>
            <StocksTab />
          </ErrorBoundary>
        )}
        {activeTab === 'results' && (
          <ErrorBoundary>
            <ResultsTab />
          </ErrorBoundary>
        )}
        {activeTab === 'run' && (
          <ErrorBoundary>
            <RunTab />
          </ErrorBoundary>
        )}
      </div>
    </div>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[ErrorBoundary]', error, info);
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 40, textAlign: 'center' }}>
          <h3 style={{ color: '#ea4335', marginBottom: 8 }}>Something went wrong</h3>
          <p style={{ color: '#666', marginBottom: 16, fontSize: 13 }}>{this.state.error.message}</p>
          <button
            style={{ padding: '8px 20px', background: '#4285f4', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontSize: 13 }}
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppShell() {
  const { refreshScenarios, selectScenario, state } = useScenario();
  const [activeTab, setActiveTab] = useState<Tab>('inputs');
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [newName, setNewName] = useState('New Scenario');
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset to Inputs tab when active scenario changes
  useEffect(() => {
    setActiveTab('inputs');
  }, [state.activeScenarioId]);

  // Keyboard shortcuts
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.ctrlKey && e.key === 'n') {
        e.preventDefault();
        setShowNewDialog(true);
      }
      if (e.ctrlKey && e.key === 'r') {
        e.preventDefault();
        setActiveTab('run');
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    if (showNewDialog && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [showNewDialog]);

  async function handleConfirmCreate() {
    const name = newName.trim();
    if (!name) return;
    try {
      setShowNewDialog(false);
      const newId = await api.scenarioCreate(name);
      await refreshScenarios();
      await selectScenario(newId);
      setNewName('New Scenario');
    } catch (err) {
      console.error('[App] handleCreateScenario failed:', err);
    }
  }

  return (
    <div style={styles.shell}>
      <Sidebar onCreateScenario={() => setShowNewDialog(true)} onScenarioSelected={() => {}} />
      <main style={styles.main}>
        <ErrorBoundary>
          <ScenarioView activeTab={activeTab} setActiveTab={setActiveTab} />
        </ErrorBoundary>
      </main>

      {showNewDialog && (
        <div style={styles.overlay} onClick={() => setShowNewDialog(false)}>
          <div style={styles.dialog} onClick={e => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 12px' }}>New Scenario</h3>
            <input
              ref={inputRef}
              style={styles.dialogInput}
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleConfirmCreate(); if (e.key === 'Escape') setShowNewDialog(false); }}
              placeholder="Scenario name"
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
              <button style={styles.dialogBtnCancel} onClick={() => setShowNewDialog(false)}>Cancel</button>
              <button style={styles.dialogBtnOk} onClick={handleConfirmCreate}>Create</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ScenarioProvider>
      <AppShell />
    </ScenarioProvider>
  );
}

const styles: Record<string, React.CSSProperties> = {
  shell: {
    display: 'flex',
    height: '100vh',
    overflow: 'hidden',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    fontSize: 14,
    color: '#333',
  },
  main: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    background: '#ffffff',
  },
  emptyState: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    textAlign: 'center',
  },
  scenarioView: {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    overflow: 'hidden',
  },
  tabBar: {
    display: 'flex',
    borderBottom: '2px solid #e0e0e0',
    padding: '0 16px',
    background: '#fafafa',
  },
  tabBtn: {
    background: 'none',
    border: 'none',
    borderBottomWidth: 2,
    borderBottomStyle: 'solid',
    borderBottomColor: 'transparent',
    marginBottom: -2,
    padding: '12px 16px',
    fontSize: 14,
    fontWeight: 500,
    color: '#666',
    cursor: 'pointer',
  },
  tabBtnActive: {
    borderBottomColor: '#4285f4',
    color: '#4285f4',
    fontWeight: 600,
  },
  tabContent: {
    flex: 1,
    overflowY: 'auto',
  },
  overlay: {
    position: 'fixed',
    inset: 0,
    background: 'rgba(0,0,0,0.4)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  dialog: {
    background: '#fff',
    borderRadius: 8,
    padding: '24px',
    minWidth: 320,
    boxShadow: '0 4px 24px rgba(0,0,0,0.2)',
  },
  dialogInput: {
    width: '100%',
    padding: '8px 12px',
    fontSize: 14,
    border: '1px solid #ccc',
    borderRadius: 4,
    outline: 'none',
    boxSizing: 'border-box' as const,
  },
  dialogBtnCancel: {
    padding: '6px 16px',
    fontSize: 13,
    border: '1px solid #ccc',
    borderRadius: 4,
    background: '#fff',
    cursor: 'pointer',
  },
  dialogBtnOk: {
    padding: '6px 16px',
    fontSize: 13,
    border: 'none',
    borderRadius: 4,
    background: '#4285f4',
    color: '#fff',
    cursor: 'pointer',
  },
};
