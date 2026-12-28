import { useState, useCallback } from 'react';
import { validateNumericInput, getInputConstraints } from '../utils/validation';

/**
 * Hook for validating numeric input fields with error and warning feedback
 *
 * Usage:
 * const { getError, getWarning, validate, clearError } = useFieldValidation();
 *
 * Then in onBlur:
 * <input onBlur={(e) => validate('equity_alloc_pct', e.target.value)} />
 *
 * Display errors and warnings:
 * {getError('field') && <span className="error">{getError('field')}</span>}
 * {getWarning('field') && <span className="warning">{getWarning('field')}</span>}
 */
export function useFieldValidation() {
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [fieldWarnings, setFieldWarnings] = useState<Record<string, string>>({});

  const validate = useCallback(
    (fieldName: string, value: string | number | null | undefined) => {
      const result = validateNumericInput(fieldName, value);

      // Handle errors. Capture into locals first — property narrowing does
      // not survive into the setState callbacks below.
      const errorMessage = result.error;
      if (!result.valid && errorMessage !== undefined) {
        setFieldErrors((prev) => ({
          ...prev,
          [fieldName]: errorMessage,
        }));
      } else {
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next[fieldName];
          return next;
        });
      }

      // Handle warnings
      const warningMessage = result.warning;
      if (warningMessage !== undefined) {
        setFieldWarnings((prev) => ({
          ...prev,
          [fieldName]: warningMessage,
        }));
      } else {
        setFieldWarnings((prev) => {
          const next = { ...prev };
          delete next[fieldName];
          return next;
        });
      }

      return result.valid;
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

  const clearWarning = useCallback((fieldName: string) => {
    setFieldWarnings((prev) => {
      const next = { ...prev };
      delete next[fieldName];
      return next;
    });
  }, []);

  const getError = useCallback(
    (fieldName: string) => fieldErrors[fieldName],
    [fieldErrors]
  );

  const getWarning = useCallback(
    (fieldName: string) => fieldWarnings[fieldName],
    [fieldWarnings]
  );

  const hasErrors = useCallback(() => Object.keys(fieldErrors).length > 0, [fieldErrors]);

  return {
    validate,
    clearError,
    clearWarning,
    getError,
    getWarning,
    hasErrors,
    allErrors: fieldErrors,
    allWarnings: fieldWarnings,
  };
}

/**
 * Helper to get HTML input attributes for a field
 */
export function getFieldInputProps(fieldName: string) {
  return getInputConstraints(fieldName);
}
