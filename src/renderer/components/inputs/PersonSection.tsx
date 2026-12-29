import { useState } from 'react';
import { api } from '../../api';
import { useScenario } from '../../context/ScenarioContext';
import type { Person } from '../../types/models';
import { useFieldValidation } from '../../hooks/useFieldValidation';
import { parseBirthYear } from '../../utils/birth-year';
import './PersonSection.css';

function calculateRmdAgeRequirement(birthDate: string | null | undefined): number {
  if (!birthDate) return 72; // Default to 72 if no birthdate

  // parseBirthYear avoids the UTC-parse/local-getFullYear drift that would
  // pick the wrong SECURE 2.0 bracket for Jan-1 birth dates west of UTC.
  const birthYear = parseBirthYear(birthDate);
  if (birthYear === null) return 72; // Default to 72 if birthdate is invalid

  if (birthYear < 1951) return 72;
  if (birthYear < 1960) return 73;
  return 75;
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

  // Percent fields are stored as FRACTIONS (0.05 = 5%) but displayed and
  // validated in PERCENTAGE POINTS (5) — matching the validation rules and
  // the user's mental model. Without this conversion a user typing "5" would
  // save 5.0 and the engine would compute a 500% contribution.
  const pctDisplay = (v: number) => String(Math.round(v * 10000) / 100);

  function handleBlur(field: string, type: 'number' | 'text' = 'number', isPercent = false) {
    // Display form of the stored value for the input's reset paths.
    const displayOf = (savedVal: unknown) =>
      savedVal != null ? (isPercent ? pctDisplay(savedVal as number) : String(savedVal)) : '';

    return (e: React.FocusEvent<HTMLInputElement>) => {
      const raw = e.target.value;
      if (type === 'number') {
        const val = raw === '' ? null : parseFloat(raw);

        // Explicitly check for NaN and treat as invalid
        if (val !== null && isNaN(val)) {
          e.target.value = displayOf((person as any)[field]);
          // Trigger validation to show error
          validate(field, val);
          setTimeout(() => e.target.focus(), 0);
          return;
        }

        if (val !== null) {
          const isValid = validate(field, val);
          if (!isValid) {
            // Reset to saved value on validation error
            e.target.value = displayOf((person as any)[field]);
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
              e.target.value = displayOf((person as any)[field]);
              // Auto-focus back on validation error
              setTimeout(() => e.target.focus(), 0);
              return;
            } else {
              setRmdError(null);
            }
          }
        }

        if (isPercent) {
          // Validate against percentage points, store the fraction.
          const decimal = val === null ? null : val / 100;
          if (decimal !== (person as any)[field]) save(field, decimal);
          if (val !== null) e.target.value = pctDisplay(val);
        } else {
          if (val !== (person as any)[field]) save(field, val);
        }
      } else {
        if (raw !== ((person as any)[field] ?? '')) save(field, raw || null);
      }
    };
  }

  const fields: Array<{ key: string; label: string; type: 'number' | 'text'; width?: number; isMoney?: boolean; isPercent?: boolean }> = [
    { key: 'birth_date', label: 'Birth Date', type: 'text', width: 130 },
    { key: 'retirement_year', label: 'Retirement Year', type: 'number' },
    { key: 'plan_through_year', label: 'Plan Through Year', type: 'number' },
    { key: 'gross_salary', label: 'Gross Salary', type: 'number', width: 120, isMoney: true },
    { key: 'annual_raise_pct', label: 'Annual Raise %', type: 'number', isPercent: true },
    { key: 'glide_path_year', label: 'Glide Path Year', type: 'number' },
    { key: 'glide_path_amount', label: 'Glide Path Amount', type: 'number', width: 120, isMoney: true },
    { key: 'contrib_401k_pct', label: '401k Contrib %', type: 'number', isPercent: true },
    { key: 'contrib_employer_match_pct', label: 'Employer Match %', type: 'number', isPercent: true },
    { key: 'contrib_employer_match_cap', label: 'Match Cap (% of Salary)', type: 'number', width: 120, isPercent: true },
    { key: 'contrib_ira', label: 'IRA Contribution', type: 'number', width: 120, isMoney: true },
    { key: 'contrib_roth_ira', label: 'Roth IRA Contrib', type: 'number', width: 120, isMoney: true },
    { key: 'contrib_taxable', label: 'Taxable Contrib', type: 'number', width: 120, isMoney: true },
    { key: 'auto_escalation_rate', label: 'Auto Escalation %', type: 'number', isPercent: true },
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
                  defaultValue={f.isPercent
                    ? ((person as any)[f.key] != null ? pctDisplay((person as any)[f.key]) : '')
                    : ((person as any)[f.key] ?? '')}
                  onBlur={handleBlur(f.key, f.type, f.isPercent)}
                  className={`person-section__input person-section__input--w${f.width ?? 100}`}
                  placeholder={f.type === 'text' ? 'YYYY-MM-DD' : ''}
                  step={f.isPercent ? '0.1' : undefined}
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
