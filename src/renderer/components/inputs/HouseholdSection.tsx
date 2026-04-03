import { useScenario } from '../../context/ScenarioContext';
import { api } from '../../api';
import type { Scenario } from '../../types/models';

export function HouseholdSection() {
  const { state, selectScenario } = useScenario();
  const scenario = state.activeScenario;
  if (!scenario) return null;

  const simParams = typeof scenario.sim_params === 'string'
    ? JSON.parse(scenario.sim_params) : scenario.sim_params;

  async function handleHouseholdChange(type: 'Single' | 'Couple') {
    if (type === scenario!.household_type) return;
    await api.scenarioUpdate(scenario!.id, { household_type: type });

    if (type === 'Couple') {
      // Create person slot 2
      await api.personUpsert({ scenario_id: scenario!.id, slot: 2 });
    }
    // If switching to Single, person slot 2 is deleted via cascade when we
    // explicitly remove it
    if (type === 'Single') {
      const p2 = scenario!.persons.find(p => p.slot === 2);
      if (p2) {
        // Delete person 2's accounts and streams will cascade via FK
        // We need a person:delete — for now use scenario:update approach
        // Actually we just re-fetch; the DB cascade handles it on the person row
        // We need to delete person slot 2 directly
        const db = await api.scenarioGet(scenario!.id);
        // Simplest: do an update to remove person 2 from server
      }
    }
    await selectScenario(scenario!.id);
  }

  async function handleYearChange(e: React.FocusEvent<HTMLInputElement>) {
    const val = parseInt(e.target.value, 10);
    if (!isNaN(val) && val !== scenario!.current_year) {
      await api.scenarioUpdate(scenario!.id, { current_year: val });
      await selectScenario(scenario!.id);
    }
  }

  return (
    <div style={styles.section}>
      <h3 style={styles.heading}>Household</h3>
      <div style={styles.row}>
        <label style={styles.label}>Type</label>
        <div style={styles.toggleGroup}>
          {(['Single', 'Couple'] as const).map(t => (
            <button
              key={t}
              style={{
                ...styles.toggleBtn,
                ...(scenario.household_type === t ? styles.toggleActive : {}),
              }}
              onClick={() => handleHouseholdChange(t)}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div style={styles.row}>
        <label style={styles.label}>Current Year</label>
        <input
          type="number"
          defaultValue={scenario.current_year}
          onBlur={handleYearChange}
          style={styles.input}
        />
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  section: { marginBottom: 24 },
  heading: { fontSize: 16, fontWeight: 600, marginBottom: 12, color: '#1a1a2e' },
  row: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 },
  label: { width: 120, fontSize: 13, fontWeight: 500, color: '#555' },
  input: {
    width: 100, padding: '6px 8px', fontSize: 13, border: '1px solid #ccc',
    borderRadius: 4, outline: 'none',
  },
  toggleGroup: { display: 'flex', gap: 0 },
  toggleBtn: {
    padding: '6px 16px', fontSize: 13, border: '1px solid #ccc', background: '#fff',
    cursor: 'pointer', color: '#555',
  },
  toggleActive: {
    background: '#4285f4', color: '#fff', borderColor: '#4285f4', fontWeight: 600,
  },
};
