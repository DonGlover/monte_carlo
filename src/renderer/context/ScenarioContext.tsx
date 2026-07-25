import React, { createContext, useContext, useReducer, useEffect, useCallback, useMemo } from 'react';
import type { ScenarioListItem, Scenario } from '../types/models';
import { api } from '../api';

interface State {
  scenarios: ScenarioListItem[];
  activeScenarioId: number | null;
  activeScenario: Scenario | null;
  loading: boolean;
}

type Action =
  | { type: 'SET_SCENARIOS'; payload: ScenarioListItem[] }
  | { type: 'SET_ACTIVE_ID'; payload: number | null }
  | { type: 'SET_ACTIVE_SCENARIO'; payload: Scenario | null }
  | { type: 'SET_LOADING'; payload: boolean };

const initialState: State = {
  scenarios: [],
  activeScenarioId: null,
  activeScenario: null,
  loading: false,
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'SET_SCENARIOS':
      return { ...state, scenarios: action.payload };
    case 'SET_ACTIVE_ID':
      return { ...state, activeScenarioId: action.payload };
    case 'SET_ACTIVE_SCENARIO':
      return { ...state, activeScenario: action.payload };
    case 'SET_LOADING':
      return { ...state, loading: action.payload };
    default:
      return state;
  }
}

interface ScenarioContextValue {
  state: State;
  dispatch: React.Dispatch<Action>;
  refreshScenarios: () => Promise<void>;
  selectScenario: (id: number) => Promise<void>;
  clearScenario: () => void;
}

const ScenarioContext = createContext<ScenarioContextValue | null>(null);

export function ScenarioProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);

  const refreshScenarios = useCallback(async () => {
    const list = await api.scenarioList();
    dispatch({ type: 'SET_SCENARIOS', payload: list });
  }, []);

  const selectScenario = useCallback(async (id: number) => {
    dispatch({ type: 'SET_ACTIVE_ID', payload: id });
    dispatch({ type: 'SET_LOADING', payload: true });
    try {
      const scenario = await api.scenarioGet(id);
      dispatch({ type: 'SET_ACTIVE_SCENARIO', payload: scenario });
    } finally {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, []);

  const clearScenario = useCallback(() => {
    dispatch({ type: 'SET_ACTIVE_ID', payload: null });
    dispatch({ type: 'SET_ACTIVE_SCENARIO', payload: null });
  }, []);

  useEffect(() => {
    refreshScenarios();
  }, [refreshScenarios]);

  const contextValue = useMemo(() => ({
    state,
    dispatch,
    refreshScenarios,
    selectScenario,
    clearScenario,
  }), [state, dispatch, refreshScenarios, selectScenario, clearScenario]);

  return (
    <ScenarioContext.Provider value={contextValue}>
      {children}
    </ScenarioContext.Provider>
  );
}

export function useScenario(): ScenarioContextValue {
  const ctx = useContext(ScenarioContext);
  if (!ctx) throw new Error('useScenario must be used within ScenarioProvider');
  return ctx;
}
