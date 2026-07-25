import { useState, useCallback } from 'react';
import { validateNumericInput, getInputConstraints } from '../utils/validation';

/**
 * Hook for validating numeric input fields with error feedback
 *
 * Usage:
 * const { error, validate, clearError } = useFieldValidation();
 *
 * Then in onBlur:
 * <input onBlur={(e) => validate('equity_alloc_pct', e.target.value)} />
 *
 * Display error:
 * {error && <span className="error-message">{error}</span>}
 */
export function useFieldValidation() {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const validate = useCallback(
    (fieldName: string, value: string | number | null | undefined) => {
      const result = validateNumericInput(fieldName, value);

      if (!result.valid && result.error) {
        setFieldErrors((prev) => ({
          ...prev,
          [fieldName]: result.error,
        }));
        return false;
      } else {
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next[fieldName];
          return next;
        });
        return true;
      }
    },
    []
  );

  const clearError = useCallback((fieldName: string) => {
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
  }, []);

  const getError = useCallback(
    (fieldName: string) => fieldErrors[fieldName],
    [fieldErrors]
  );

  const hasErrors = useCallback(() => Object.keys(fieldErrors).length > 0, [fieldErrors]);

  return {
    validate,
    clearError,
    getError,
    hasErrors,
    allErrors: fieldErrors,
  };
}

/**
 * Helper to get HTML input attributes for a field
 */
export function getFieldInputProps(fieldName: string) {
  return getInputConstraints(fieldName);
}
