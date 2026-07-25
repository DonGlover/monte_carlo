import { useState } from 'react';
import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { Person } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import './PersonSection.css';

function calculateRmdAgeRequirement(birthDate: string | null | undefined): number {
  if (!birthDate) return 72; // Default to 72 if no birthdate

  try {
    const birth = new Date(birthDate);
    const birthYear = birth.getFullYear();
    const birthMonth = birth.getMonth() + 1;

    if (birthYear < 1951) return 72;
    if (birthYear < 1960) return 73;
    return 75;
  } catch {
    return 72; // Default to 72 if birthdate is invalid
  }
}

interface Props {
  person: Person;
  slotLabel: string;
}

export function PersonSection({ person, slotLabel }: Props) {
  const [rmdError, setRmdError] = useState<string | null>(null);
  const { selectScenario, state } = useScenario();
  const { validate, getError, getWarning } = useFieldValidation();

  async function save(field: string, value: unknown) {
    try {
      await api.personUpsert({ id: person.id, scenario_id: person.scenario_id, slot: person.slot, [field]: value });
      if (state.activeScenarioId) await selectScenario(state.activeScenarioId);
    } catch (error: any) {
      console.error(`Failed to save ${field}:`, error);
      // Error was already caught and user was notified via error boundary
      // Just re-throw to maintain current error behavior
      throw error;
    }
  }

  function handleBlur(field: string, type: 'number' | 'text' = 'number') {
    return (e: React.FocusEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      if (type === 'number') {
        const val = raw === '' ? null : parseFloat(raw);

        // Explicitly check for NaN and treat as invalid
        if (val !== null && isNaN(val)) {
          const savedVal = (person as any)[field];
          if (savedVal != null) {
            e.target.value = String(savedVal);
          } else {
            e.target.value = '';
          }
          // Trigger validation to show error
          validate(field, val);
          setTimeout(() => e.target.focus(), 0);
          return;
        }

        if (val !== null) {
          const isValid = validate(field, val);
          if (!isValid) {
            // Reset to saved value on validation error
            const savedVal = (person as any)[field];
            if (savedVal != null) {
              e.target.value = String(savedVal);
            } else {
              e.target.value = '';
            }
            // Auto-focus back on validation error
            setTimeout(() => e.target.focus(), 0);
            return;
          }

          // RMD age check: must be at least the calculated minimum based on birth year
          if (field === 'rmd_start_age') {
            const rmdMinAge = calculateRmdAgeRequirement(person.birth_date);
            if (val < rmdMinAge) {
              setRmdError(`RMD cannot start before age ${rmdMinAge}`);
              // Reset to saved value on RMD validation error
              const savedVal = (person as any)[field];
              if (savedVal != null) {
                e.target.value = String(savedVal);
              } else {
                e.target.value = '';
              }
              // Auto-focus back on validation error
              setTimeout(() => e.target.focus(), 0);
              return;
            } else {
              setRmdError(null);
            }
          }
        }
        if (val !== (person as any)[field]) save(field, val);
      } else {
        if (raw !== ((person as any)[field] ?? '')) save(field, raw || null);
      }
    };
  }

  const fields: Array<{ key: string; label: string; type: 'number' | 'text'; width?: number; isMoney?: boolean }> = [
    { key: 'birth_date', label: 'Birth Date', type: 'text', width: 130 },
    { key: 'retirement_year', label: 'Retirement Year', type: 'number' },
    { key: 'plan_through_year', label: 'Plan Through Year', type: 'number' },
    { key: 'gross_salary', label: 'Gross Salary', type: 'number', width: 120, isMoney: true },
    { key: 'annual_raise_pct', label: 'Annual Raise %', type: 'number' },
    { key: 'glide_path_year', label: 'Glide Path Year', type: 'number' },
    { key: 'glide_path_amount', label: 'Glide Path Amount', type: 'number', width: 120, isMoney: true },
    { key: 'contrib_401k_pct', label: '401k Contrib %', type: 'number' },
    { key: 'contrib_employer_match_pct', label: 'Employer Match %', type: 'number' },
    { key: 'contrib_employer_match_cap', label: 'Employer Match Cap', type: 'number', width: 120 },
    { key: 'contrib_ira', label: 'IRA Contribution', type: 'number', width: 120, isMoney: true },
    { key: 'contrib_roth_ira', label: 'Roth IRA Contrib', type: 'number', width: 120, isMoney: true },
    { key: 'contrib_taxable', label: 'Taxable Contrib', type: 'number', width: 120, isMoney: true },
    { key: 'auto_escalation_rate', label: 'Auto Escalation %', type: 'number' },
    { key: 'rmd_start_age', label: 'RMD Start Age', type: 'number' },
  ];

  return (
    <div className="person-section">
      <h3 className="person-section__heading">{slotLabel}</h3>
      <div className="person-section__grid">
        {fields.map(f => (
          <div key={f.key} className="person-section__field">
            <label className="person-section__label">{f.label}</label>
            {f.isMoney ? (
              <div>
                <span className="person-section__input-wrap">
                  <span className="person-section__dollar">$</span>
                  <input
                    type="text"
                    defaultValue={(person as any)[f.key] != null ? (person as any)[f.key].toLocaleString() : ''}
                    onBlur={e => {
                      const raw = e.target.value.replace(/,/g, '');
                      const val = raw === '' ? null : parseFloat(raw);
                      if (val !== null) {
                        const isValid = validate(f.key, val);
                        if (!isValid) {
                          if (!isNaN(val)) e.target.value = val.toLocaleString();
                          // Auto-focus back on validation error
                          setTimeout(() => e.target.focus(), 0);
                          return;
                        }
                      }
                      if (val !== (person as any)[f.key]) save(f.key, val);
                      if (val != null && !isNaN(val)) e.target.value = val.toLocaleString();
                    }}
                    className={`person-section__input person-section__input--w${f.width ?? 100}`}
                    placeholder={f.type === 'text' ? 'YYYY-MM-DD' : ''}
                  />
                </span>
                {getError(f.key) && (
                  <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
                    {getError(f.key)}
                  </div>
                )}
                {getWarning(f.key) && (
                  <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
                    {getWarning(f.key)}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <input
                  type={f.type === 'number' ? 'number' : 'text'}
                  defaultValue={(person as any)[f.key] ?? ''}
                  onBlur={handleBlur(f.key, f.type)}
                  className={`person-section__input person-section__input--w${f.width ?? 100}`}
                  placeholder={f.type === 'text' ? 'YYYY-MM-DD' : ''}
                  step={f.key.includes('pct') || f.key.includes('rate') ? '0.01' : undefined}
                />
                {f.type === 'number' && getError(f.key) && (
                  <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
                    {getError(f.key)}
                  </div>
                )}
                {f.key === 'rmd_start_age' && rmdError && (
                  <div style={{ color: '#dc3545', fontSize: '11px', marginTop: '2px' }}>
                    {rmdError}
                  </div>
                )}
                {f.type === 'number' && getWarning(f.key) && (
                  <div style={{ color: '#ff9800', fontSize: '11px', marginTop: '2px' }}>
                    {getWarning(f.key)}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
