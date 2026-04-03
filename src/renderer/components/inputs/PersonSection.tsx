import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { Person } from '../../types/models';
import './PersonSection.css';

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
    <div className="person-section">
      <h3 className="person-section__heading">{slotLabel}</h3>
      <div className="person-section__grid">
        {fields.map(f => (
          <div key={f.key} className="person-section__field">
            <label className="person-section__label">{f.label}</label>
            <input
              type={f.type === 'number' ? 'number' : 'text'}
              defaultValue={(person as any)[f.key] ?? ''}
              onBlur={handleBlur(f.key, f.type)}
              className={`person-section__input person-section__input--w${f.width ?? 100}`}
              placeholder={f.type === 'text' ? 'YYYY-MM-DD' : ''}
              step={f.key.includes('pct') || f.key.includes('rate') ? '0.01' : undefined}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
