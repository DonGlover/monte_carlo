import { useState } from 'react';
import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { Person } from '../../types/models';

interface Props {
  person: Person;
  slotLabel: string;
}

export function PersonSection({ person, slotLabel }: Props) {
  const { selectScenario, state } = useScenario();

  async function save(field: string, value: unknown) {
    await api.personUpsert({ id: person.id, scenario_id: person.scenario_id, slot: person.slot, [field]: value });
    if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
  }

  function handleBlur(field: string, type: 'number' | 'text' = 'number') {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      if (type === 'number') {
        const val = raw === '' ? null : parseFloat(raw);
        if (val !== (person as any)[field]) save(field, val);
      } else {
        if (raw !== ((person as any)[field] ?? '')) save(field, raw || null);
      }
    };
  }

  const fields: Array<{ key: string; label: string; type: 'number' | 'text'; width?: number }> = [
    { key: 'birth_date', label: 'Birth Date', type: 'text', width: 130 },
    { key: 'retirement_year', label: 'Retirement Year', type: 'number' },
    { key: 'plan_through_year', label: 'Plan Through Year', type: 'number' },
    { key: 'gross_salary', label: 'Gross Salary', type: 'number', width: 120 },
    { key: 'annual_raise_pct', label: 'Annual Raise %', type: 'number' },
    { key: 'glide_path_year', label: 'Glide Path Year', type: 'number' },
    { key: 'glide_path_amount', label: 'Glide Path Amount', type: 'number', width: 120 },
    { key: 'contrib_401k_pct', label: '401k Contrib %', type: 'number' },
    { key: 'contrib_employer_match_pct', label: 'Employer Match %', type: 'number' },
    { key: 'contrib_employer_match_cap', label: 'Employer Match Cap', type: 'number', width: 120 },
    { key: 'contrib_ira', label: 'IRA Contribution', type: 'number', width: 120 },
    { key: 'contrib_roth_ira', label: 'Roth IRA Contrib', type: 'number', width: 120 },
    { key: 'contrib_taxable', label: 'Taxable Contrib', type: 'number', width: 120 },
    { key: 'auto_escalation_rate', label: 'Auto Escalation %', type: 'number' },
  ];

  return (
    <div style={styles.section}>
      <h3 style={styles.heading}>{slotLabel}</h3>
      <div style={styles.grid}>
        {fields.map(f => (
          <div key={f.key} style={styles.field}>
            <label style={styles.label}>{f.label}</label>
            <input
              type={f.type === 'number' ? 'number' : 'text'}
              defaultValue={(person as any)[f.key] ?? ''}
              onBlur={handleBlur(f.key, f.type)}
              style={{ ...styles.input, width: f.width ?? 100 }}
              placeholder={f.type === 'text' ? 'YYYY-MM-DD' : ''}
              step={f.key.includes('pct') || f.key.includes('rate') ? '0.01' : undefined}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  section: { marginBottom: 24, padding: '16px', background: '#f8f9fa', borderRadius: 8 },
  heading: { fontSize: 15, fontWeight: 600, marginBottom: 12, color: '#1a1a2e' },
  grid: { display: 'flex', flexWrap: 'wrap', gap: '8px 20px' },
  field: { display: 'flex', flexDirection: 'column', gap: 2 },
  label: { fontSize: 11, fontWeight: 500, color: '#777' },
  input: {
    padding: '5px 8px', fontSize: 13, border: '1px solid #ccc',
    borderRadius: 4, outline: 'none',
  },
};
