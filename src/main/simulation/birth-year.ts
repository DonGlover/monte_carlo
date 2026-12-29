// Timezone-safe birth-year extraction (shared by age/RMD derivations).
//
// JS parses ISO date-only strings ('YYYY-MM-DD') as UTC midnight, so
// `new Date(s).getFullYear()` (LOCAL time) can land on the PREVIOUS calendar
// year for machines west of UTC: a '1951-01-01' birth becomes 1950-12-31
// local, inflating every derived age by one year — wrong RMD divisor, wrong
// SECURE 2.0 RMD start age, wrong annuity exclusion-ratio age. Non-ISO
// formats are parsed by the engine as local time, where getFullYear() is
// already correct; we only shortcut the ISO-style prefix.
//
// Renderer twin: src/renderer/utils/birth-year.ts (keep in sync).

export function parseBirthYear(birthDate: string): number | null {
  const m = /^(\d{4})\b/.exec(birthDate.trim());
  if (m) return parseInt(m[1], 10);
  const d = new Date(birthDate);
  return isNaN(d.getTime()) ? null : d.getFullYear();
}
