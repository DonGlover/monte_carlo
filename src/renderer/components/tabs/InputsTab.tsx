import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import { HouseholdSection } from '../inputs/HouseholdSection';
import { PersonSection } from '../inputs/PersonSection';
import { AccountCard } from '../inputs/AccountCard';
import { IncomeStreamCard } from '../inputs/IncomeStreamCard';
import { SimulationAssumptions } from '../inputs/SimulationAssumptions';
import { IncomePreview } from '../inputs/IncomePreview';
import type { Person } from '../../types/models';
import './InputsTab.css';

export function InputsTab() {
  const { state, selectScenario } = useScenario();
  const scenario = state.activeScenario;
  if (!scenario) return null;

  const persons = scenario.persons ?? [];
  const accounts = scenario.accounts ?? [];
  const streams = scenario.incomeStreams ?? [];

  async function addAccount(person: Person) {
    await api.accountUpsert({
      person_id: person.id,
      scenario_id: scenario!.id,
      account_type: '401k',
    });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  async function addIncomeStream(person: Person) {
    await api.incomeStreamUpsert({
      scenario_id: scenario!.id,
      person_id: person.id,
      type: 'ss',
    });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  return (
    <div className="inputs-tab">
      <HouseholdSection />

      {persons.map(p => {
        const personAccounts = accounts.filter(a => a.person_id === p.id);
        const personStreams = streams.filter(s => s.person_id === p.id);
        const label = scenario!.household_type === 'Single'
          ? 'Person'
          : `Person ${p.slot}`;

        return (
          <div key={p.id}>
            <PersonSection person={p} slotLabel={label} />

            <div className="inputs-tab__sub-section">
              <div className="inputs-tab__sub-header">
                <h4 className="inputs-tab__sub-title">Accounts — {label}</h4>
                <button className="inputs-tab__add-btn" onClick={() => addAccount(p)}>+ Add Account</button>
              </div>
              {personAccounts.length === 0 && (
                <div className="inputs-tab__empty">No accounts yet. Click "+ Add Account" to start.</div>
              )}
              {personAccounts.map(a => <AccountCard key={a.id} account={a} />)}
            </div>

            <div className="inputs-tab__sub-section">
              <div className="inputs-tab__sub-header">
                <h4 className="inputs-tab__sub-title">Income Streams — {label}</h4>
                <button className="inputs-tab__add-btn" onClick={() => addIncomeStream(p)}>+ Add Stream</button>
              </div>
              {personStreams.length === 0 && (
                <div className="inputs-tab__empty">No income streams yet.</div>
              )}
              {personStreams.map(s => <IncomeStreamCard key={s.id} stream={s} />)}
            </div>
          </div>
        );
      })}

      <hr className="inputs-tab__divider" />
      <IncomePreview />
      <SimulationAssumptions />
    </div>
  );
}
