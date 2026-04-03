import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import { HouseholdSection } from '../inputs/HouseholdSection';
import { PersonSection } from '../inputs/PersonSection';
import { AccountCard } from '../inputs/AccountCard';
import { IncomeStreamCard } from '../inputs/IncomeStreamCard';
import { SimulationAssumptions } from '../inputs/SimulationAssumptions';
import { IncomePreview } from '../inputs/IncomePreview';
import type { Person } from '../../types/models';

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
    <div style={{ padding: 24, maxWidth: 900 }}>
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

            <div style={styles.subSection}>
              <div style={styles.subHeader}>
                <h4 style={styles.subTitle}>Accounts — {label}</h4>
                <button style={styles.addBtn} onClick={() => addAccount(p)}>+ Add Account</button>
              </div>
              {personAccounts.length === 0 && (
                <div style={styles.empty}>No accounts yet. Click "+ Add Account" to start.</div>
              )}
              {personAccounts.map(a => <AccountCard key={a.id} account={a} />)}
            </div>

            <div style={styles.subSection}>
              <div style={styles.subHeader}>
                <h4 style={styles.subTitle}>Income Streams — {label}</h4>
                <button style={styles.addBtn} onClick={() => addIncomeStream(p)}>+ Add Stream</button>
              </div>
              {personStreams.length === 0 && (
                <div style={styles.empty}>No income streams yet.</div>
              )}
              {personStreams.map(s => <IncomeStreamCard key={s.id} stream={s} />)}
            </div>
          </div>
        );
      })}

      <hr style={{ border: 'none', borderTop: '1px solid #e0e0e0', margin: '24px 0' }} />
      <IncomePreview />
      <SimulationAssumptions />
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  subSection: { marginBottom: 20, marginLeft: 8 },
  subHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  subTitle: { fontSize: 14, fontWeight: 600, color: '#444', margin: 0 },
  addBtn: {
    fontSize: 12, padding: '4px 12px', border: '1px solid #4285f4', borderRadius: 4,
    background: '#fff', color: '#4285f4', cursor: 'pointer', fontWeight: 500,
  },
  empty: { fontSize: 13, color: '#aaa', padding: '8px 0' },
};
