import en from '../data/locales/en.json';
import mr from '../data/locales/mr.json';
import hin from '../data/locales/hin.json';
import type { BilingualMode } from '../models/fields/types';

/**
 * Add any new language by importing its JSON file and adding it here.
 * Zero if/else language chains anywhere in the app.
 */
const LOCALE_FILES: Record<string, Record<string, string>> = {
  en,
  mr,
  hin,
};

export interface NumericRule {
  min?: number;
  max?: number;
  integerOnly?: boolean;
  decimals?: number;
}

export interface TextLengthRule {
  minLength?: number;
  maxLength?: number;
}

/**
 * All standard regex pattern presets in one place.
 */
export const PATTERN_PRESETS: Record<string, RegExp> = {
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  IN_MOBILE: /^[6-9]\d{9}$/,
  IN_PIN_CODE: /^[1-9][0-9]{5}$/,
};

/**
 * Lowest priority defaults (only used when the JSON schema omits limits).
 */
export const TYPE_BASED_NUMERIC_DEFAULTS: Record<string, NumericRule> = {
  integer: { integerOnly: true },
  number: { integerOnly: false },
  decimal: { integerOnly: false, decimals: 2 },
};

export const TYPE_BASED_TEXT_DEFAULTS: Record<string, TextLengthRule> = {
  text: { minLength: 1, maxLength: 255 },
  longtext: { minLength: 1, maxLength: 1000 },
};

/**
 * Highest priority overrides (optional — overrides JSON schema without editing JSON).
 */
export const FIELD_EXCEPTIONS: Record<string, NumericRule & TextLengthRule> = {
  // Example:
  // address: { minLength: 5, maxLength: 150 },
  // monthly_income: { min: 15000, max: 5000000, integerOnly: false },
};

/**
 * Direct one-line locale file lookup.
 */
export const getMessages = (mode: string): Record<string, string> =>
  LOCALE_FILES[mode] || LOCALE_FILES.en;

/**
 * Formats a localized validation message from the JSON locale file.
 * Supports single modes ('en', 'mr', 'hin') and combined modes ('en+mr', 'en+hin').
 */
export function getMessage(
  key: string,
  mode: BilingualMode | string = 'en',
  vars: Record<string, string | number> = {}
): string {
  const formatSingle = (code: string) => {
    const dict = getMessages(code);
    const template = dict[key] || LOCALE_FILES.en[key] || '';
    return Object.entries(vars).reduce(
      (str, [k, v]) => str.replace(new RegExp(`{{${k}}}`, 'g'), String(v)),
      template
    );
  };

  if (mode.includes('+')) {
    return mode.split('+').map(formatSingle).join(' / ');
  }

  return formatSingle(mode);
}

export function formatLimit(num: number): string {
  return num.toLocaleString('en-IN');
}

export function resolveNumericRule(
  varName: string,
  type: string,
  dataType?: string,
  schemaMin?: number,
  schemaMax?: number,
  schemaIntegerOnly?: boolean,
  schemaDecimals?: number
): NumericRule {
  const exception = FIELD_EXCEPTIONS[varName];
  const typeKey =
    dataType === 'integer' || type === 'integer'
      ? 'integer'
      : type === 'decimal'
      ? 'decimal'
      : 'number';
  const defaults = TYPE_BASED_NUMERIC_DEFAULTS[typeKey] || {};

  return {
    min: exception?.min ?? schemaMin ?? defaults.min,
    max: exception?.max ?? schemaMax ?? defaults.max,
    integerOnly: exception?.integerOnly ?? schemaIntegerOnly ?? defaults.integerOnly,
    decimals: exception?.decimals ?? schemaDecimals ?? defaults.decimals,
  };
}

export function resolveTextLengthRule(
  varName: string,
  type: string,
  schemaMinLength?: number,
  schemaMaxLength?: number
): TextLengthRule {
  const exception = FIELD_EXCEPTIONS[varName];
  const defaults = TYPE_BASED_TEXT_DEFAULTS[type] || TYPE_BASED_TEXT_DEFAULTS.text;

  return {
    minLength: exception?.minLength ?? schemaMinLength ?? defaults.minLength,
    maxLength: exception?.maxLength ?? schemaMaxLength ?? defaults.maxLength,
  };
}

export function buildNumericRangeHint(
  min?: number,
  max?: number,
  mode: BilingualMode | string = 'en'
): string | undefined {
  const minStr = min !== undefined ? formatLimit(min) : undefined;
  const maxStr = max !== undefined ? formatLimit(max) : undefined;

  if (minStr && maxStr) return getMessage('rangeHint', mode, { min: minStr, max: maxStr });
  if (minStr) return getMessage('minHint', mode, { min: minStr });
  if (maxStr) return getMessage('maxHint', mode, { max: maxStr });
  return undefined;
}

export function buildTextLengthHint(
  minLength?: number,
  maxLength?: number,
  mode: BilingualMode | string = 'en'
): string | undefined {
  if (minLength !== undefined && maxLength !== undefined) {
    return getMessage('lengthRangeHint', mode, { min: minLength, max: maxLength });
  }
  if (minLength !== undefined) return getMessage('minLengthHint', mode, { min: minLength });
  if (maxLength !== undefined) return getMessage('maxLengthHint', mode, { max: maxLength });
  return undefined;
}

/**
 * Single centralized entry point for all standard field validations.
 */
export function validateFieldValue(params: {
  varName: string;
  type: string;
  dataType?: string;
  label: string;
  value: any;
  required: boolean;
  mode: BilingualMode | string;
  schemaMin?: number;
  schemaMax?: number;
  schemaIntegerOnly?: boolean;
  schemaDecimals?: number;
  schemaMinLength?: number;
  schemaMaxLength?: number;
  pattern?: { preset?: string; regex?: string };
  patternMessage?: string;
}): string | null {
  const { value, required, mode, label, type, dataType, varName } = params;

  if (type === 'note' || type === 'calculated') return null;

  const isEmpty =
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '') ||
    (Array.isArray(value) && value.length === 0);

  if (isEmpty) {
    return required ? getMessage('required', mode, { label }) : null;
  }

  // Pattern check
  if (params.pattern && typeof value === 'string') {
    let regex: RegExp | null = null;
    if (params.pattern.preset && PATTERN_PRESETS[params.pattern.preset]) {
      regex = PATTERN_PRESETS[params.pattern.preset];
    } else if (params.pattern.regex) {
      regex = new RegExp(params.pattern.regex.replace(/\\p\{L\}/g, 'A-Za-z\\u0900-\\u097F'));
    }
    if (regex && !regex.test(value.trim())) {
      return params.patternMessage || getMessage('invalidFormat', mode, { label });
    }
  }

  // Numeric checks
  if (
    type === 'number' ||
    type === 'integer' ||
    type === 'decimal' ||
    dataType === 'number' ||
    dataType === 'integer'
  ) {
    const rule = resolveNumericRule(
      varName,
      type,
      dataType,
      params.schemaMin,
      params.schemaMax,
      params.schemaIntegerOnly,
      params.schemaDecimals
    );
    const num = Number(value);
    if (Number.isNaN(num)) return getMessage('invalidNumber', mode);
    if (rule.integerOnly && !Number.isInteger(num)) return getMessage('integerOnly', mode);
    if (rule.min !== undefined && num < rule.min) {
      return getMessage('minValue', mode, { min: formatLimit(rule.min) });
    }
    if (rule.max !== undefined && num > rule.max) {
      return getMessage('maxValue', mode, { max: formatLimit(rule.max) });
    }
  }

  // Text length checks
  if ((type === 'text' || type === 'longtext') && typeof value === 'string') {
    const rule = resolveTextLengthRule(
      varName,
      type,
      params.schemaMinLength,
      params.schemaMaxLength
    );
    const len = value.trim().length;
    if (rule.minLength !== undefined && len < rule.minLength) {
      return getMessage('minLength', mode, { min: rule.minLength });
    }
    if (rule.maxLength !== undefined && len > rule.maxLength) {
      return getMessage('maxLength', mode, { max: rule.maxLength });
    }
  }

  return null;
}