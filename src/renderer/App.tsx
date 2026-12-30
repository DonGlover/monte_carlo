import { useState, useRef, useEffect, Component } from 'react';
import type { ReactNode } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { ScenarioProvider, useScenario } from './context/ScenarioContext';
import { Sidebar } from './components/sidebar/Sidebar';
import { InputsTab } from './components/tabs/InputsTab';
import { BudgetTab } from './components/tabs/BudgetTab';
import { StocksTab } from './components/tabs/StocksTab';
import { ResultsTab } from './components/tabs/ResultsTab';
import { PrintReport } from './components/reports/PrintReport';
import { api } from './api';
import './App.css';

type Tab = 'results' | 'inputs' | 'budget' | 'stocks';
const TABS: { key: Tab; label: string }[] = [
  { key: 'results', label: 'Results' },
  { key: 'inputs', label: 'Inputs' },
  { key: 'budget', label: 'Budget' },
  { key: 'stocks', label: 'Stocks' },
];

interface ScenarioViewProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
}

function ScenarioView({ activeTab, setActiveTab }: ScenarioViewProps) {
  const { state } = useScenario();

  if (!state.activeScenarioId) {
    return (
      <div className="app__empty-state">
        <h2 className="app__empty-title">No scenario selected</h2>
        <p className="app__empty-text">Select a scenario from the sidebar or create a new one.</p>
      </div>
    );
  }

  return (
    <div className="app__scenario-view">
      <div className="app__tab-bar">
        {TABS.map(tab => (
          <button
            key={tab.key}
            className={`app__tab-btn${activeTab === tab.key ? ' app__tab-btn--active' : ''}`}
            onClick={() => setActiveTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="app__tab-content">
        {activeTab === 'results' && (
          <ErrorBoundary>
            <ResultsTab />
          </ErrorBoundary>
        )}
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
        <div className="app__error-boundary">
          <h3 className="app__error-title">Something went wrong</h3>
          <p className="app__error-message">{this.state.error.message}</p>
          <button
            className="app__error-btn"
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

function PrintView() {
  const location = useLocation();
  const navigate = useNavigate();
  const [printData, setPrintData] = useState<{ run: any, scenario: any, mode: 'results-only' | 'full-report' } | null>(null);

  useEffect(() => {
    const handler = (data: any) => {
      document.body.classList.add('print-preview');
      setPrintData(data);
    };
    // Use the unsubscribe returned by onPrintRequest — it removes the exact
    // wrapper listener that was registered. (The old offPrintRequest(handler)
    // was a no-op and leaked the listener when PrintView unmounted.)
    const unsubscribe = api.onPrintRequest(handler);
    return () => {
      document.body.classList.remove('print-preview');
      unsubscribe();
    };
  }, []);

  // Removed automatic doPrint() call - PrintReport component now handles this
  // with proper chart detection logic

  if (!printData) {
    return <div>Preparing report...</div>;
  }

  return <PrintReport run={printData.run} scenario={printData.scenario} mode={printData.mode} />;
}

function AppShell() {
  const { refreshScenarios, selectScenario, state } = useScenario();
  const [activeTab, setActiveTab] = useState<Tab>('results');
  const [showNewDialog, setShowNewDialog] = useState(false);
  const [newName, setNewName] = useState('New Scenario');
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset to Inputs tab when active scenario changes
  useEffect(() => {
    setActiveTab('results');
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
        setActiveTab('results');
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
    <div className="app__shell">
      <Sidebar onCreateScenario={() => setShowNewDialog(true)} onScenarioSelected={() => {}} />
      <main className="app__main">
        <ErrorBoundary>
          <ScenarioView activeTab={activeTab} setActiveTab={setActiveTab} />
        </ErrorBoundary>
      </main>

      {showNewDialog && (
        <div className="app__overlay" onClick={() => setShowNewDialog(false)}>
          <div className="app__dialog" onClick={e => e.stopPropagation()}>
            <h3 className="app__dialog-title">New Scenario</h3>
            <input
              ref={inputRef}
              className="app__dialog-input"
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleConfirmCreate(); if (e.key === 'Escape') setShowNewDialog(false); }}
              placeholder="Scenario name"
            />
            <div className="app__dialog-actions">
              <button className="app__dialog-btn app__dialog-btn--cancel" onClick={() => setShowNewDialog(false)}>Cancel</button>
              <button className="app__dialog-btn app__dialog-btn--ok" onClick={handleConfirmCreate}>Create</button>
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
      <Routes>
        <Route path="/" element={<AppShell />} />
        <Route path="/print-preview" element={<PrintView />} />
      </Routes>
    </ScenarioProvider>
  );
}
