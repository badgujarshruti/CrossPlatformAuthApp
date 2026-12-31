export type BilingualMode = 'en' | 'mr' | 'hin' | 'en+mr' | 'en+hin';

export interface LocalizedText {
  en: string;
  mr?: string;
  hin?: string;
  hi?: string;
}

export interface RawOptionItem {
  value: string;
  label: LocalizedText | string;
  parent?: string;
}

export interface ValidationRuleItem {
  id: string;
  rule: any;
  message: LocalizedText | string;
  severity: 'BLOCK' | 'WARN';
}

export interface PatternSpec {
  regex?: string;
  preset?: 'EMAIL' | 'IN_MOBILE' | 'IN_PIN_CODE';
}

export interface RawFieldJSON {
  // Identifiers (V1 uses varName, V2 uses id)
  id?: string;
  varName?: string;
  type: string;
  dataType?: string;
  label: LocalizedText | string;
  help?: LocalizedText | string;
  placeholder?: LocalizedText | string;

  // Required & Conditional Visibility
  required?: boolean;
  isRequired?: boolean;
  visibleIf?: any;

  // Inside RawFieldJSON in src/models/fields/types.ts, update these two lines:
  optionsList?: string;
  options?: (RawOptionItem | string)[];
  parentField?: string;
  hasQuantityInput?: boolean;

  // Text & Pattern Constraints
  minLength?: number;
  maxLength?: number;
  pattern?: PatternSpec;
  patternMessage?: LocalizedText | string;

  // Number & Decimal Constraints
  min?: number | any;
  max?: number | any;
  integerOnly?: boolean;
  decimals?: number;

  // Checkboxes & Multi-Select Constraints
  minSelect?: number;
  maxSelect?: number;

  // Date & Time
  format?: string;
  default?: any;

  // Repeatable Group
  minRows?: number;
  maxRows?: number;
  addButtonLabel?: LocalizedText | string;
  fields?: RawFieldJSON[];

  // Matrix Grid
  rows?: { id: string; label: LocalizedText | string }[];
  columns?: { optionsList?: string; options?: RawOptionItem[] };
  cellType?: string;
  requireAllRows?: boolean;

  // Calculated Field
  expression?: any;

  // GPS & Map Pin
  minAccuracyM?: number;
  allowManualEntry?: boolean;
  maxDistanceFromField?: { field: string; meters: number };

  // Media, Photo, Video, Audio, File, Signature
  minCount?: number;
  maxCount?: number;
  maxSizeMB?: number;
  maxDurationSec?: number;
  accept?: string[];
  source?: string[];
  requireGeoTag?: boolean;

  // Barcode / QR
  formats?: string[];

  // Custom JsonLogic Validations (BLOCK / WARN)
  validations?: ValidationRuleItem[];

  // V1 Layout Metadata
  layout?: {
    columnSpan?: number;
    section?: string;
  };
}

export interface FieldValidationResult {
  blockErrors: string[];
  warnings: string[];
}

export interface FieldRenderContext {
  bilingualMode: BilingualMode;
  value: any;
  allValues?: Record<string, any>;
  onChange: (varName: string, newValue: any) => void;
  colors: any;
  typography: any;
  error?: string;
  warning?: string;
}

export interface CheckboxQuantityItem {
  checked: boolean;
  kg: string;
}

export type CheckboxGroupValue = Record<string, CheckboxQuantityItem>;