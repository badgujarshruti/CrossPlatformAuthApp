import React from 'react';
import {
  BilingualMode,
  LocalizedText,
  RawFieldJSON,
  RawOptionItem,
  FieldRenderContext,
  FieldValidationResult,
} from './types';
import { evaluateJsonLogic } from '../../utils/jsonLogicEngine';
import {
  resolveNumericRule,
  resolveTextLengthRule,
  buildNumericRangeHint,
  buildTextLengthHint,
} from '../../utils/validationConfig';

export const PATTERN_PRESETS: Record<string, RegExp> = {
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  IN_MOBILE: /^[6-9]\d{9}$/,
  IN_PIN_CODE: /^[1-9][0-9]{5}$/,
};

export abstract class FormField {
  public readonly varName: string;
  public readonly type: string;
  public readonly dataType?: string;
  public readonly label: LocalizedText;
  public readonly help?: LocalizedText;
  public readonly required: boolean;
  public readonly options: RawOptionItem[];
  public readonly raw: RawFieldJSON;

  constructor(raw: RawFieldJSON) {
    this.raw = raw;
    this.varName = raw.varName || raw.id || `field_${Math.random().toString(36).slice(2, 7)}`;
    this.type = raw.type;
    this.dataType = raw.dataType;
    this.label = this.normalizeLocalized(raw.label);
    this.help = raw.help ? this.normalizeLocalized(raw.help) : undefined;
    this.required = Boolean(raw.required ?? raw.isRequired ?? false);
    this.options = (raw.options || []).map((opt) =>
      typeof opt === 'string' ? { value: opt, label: { en: opt } } : opt
    );
  }

  protected normalizeLocalized(input: LocalizedText | string | undefined): LocalizedText {
    if (!input) return { en: '' };
    if (typeof input === 'string') return { en: input };
    return {
      en: input.en || '',
      mr: input.mr,
      hin: input.hin || input.hi,
      hi: input.hi || input.hin,
    };
  }

  public getLocalizedText(textObj: LocalizedText | string | undefined, mode: BilingualMode): string {
    const loc = this.normalizeLocalized(textObj);
    const hindi = loc.hin || loc.hi || loc.en;
    const marathi = loc.mr || loc.hin || loc.hi || loc.en;

    if (mode === 'en+mr') return loc.mr || loc.hin || loc.hi ? `${loc.en} / ${marathi}` : loc.en;
    if (mode === 'en+hin') return loc.hin || loc.hi ? `${loc.en} / ${hindi}` : loc.en;
    if (mode === 'mr') return marathi;
    if (mode === 'hin') return hindi;
    return loc.en;
  }

  /**
   * Resolves numeric rules dynamically by:
   * 1. FIELD_EXCEPTIONS (optional) -> 2. JSON schema -> 3. Type defaults (integer/number/decimal)
   */
  public getEffectiveNumericLimits(): {
    min?: number;
    max?: number;
    integerOnly?: boolean;
    decimals?: number;
  } {
    return resolveNumericRule(
      this.varName,
      this.type,
      this.dataType,
      typeof this.raw.min === 'number' ? this.raw.min : undefined,
      typeof this.raw.max === 'number' ? this.raw.max : undefined,
      this.raw.integerOnly ?? (this.type === 'integer' || this.dataType === 'integer'),
      this.raw.decimals
    );
  }

  /**
   * Resolves text length rules dynamically by:
   * 1. FIELD_EXCEPTIONS (optional) -> 2. JSON schema -> 3. Type defaults (text/longtext)
   */
  public getEffectiveTextLimits(): {
    minLength?: number;
    maxLength?: number;
  } {
    return resolveTextLengthRule(
      this.varName,
      this.type,
      this.raw.minLength,
      this.raw.maxLength
    );
  }

  public getDisplayLabel(mode: BilingualMode): string {
    const text = this.getLocalizedText(this.label, mode);
    return this.required && this.type !== 'note' && this.type !== 'calculated'
      ? `${text} *`
      : text;
  }

  public getDisplayPlaceholder(mode: BilingualMode): string {
    if (this.raw.placeholder) {
      return this.getLocalizedText(this.raw.placeholder, mode);
    }

    // Dynamic range hint for numeric fields (integer, number, decimal)
    if (
      this.type === 'number' ||
      this.type === 'integer' ||
      this.type === 'decimal' ||
      this.dataType === 'number' ||
      this.dataType === 'integer'
    ) {
      const { min, max } = this.getEffectiveNumericLimits();
      const rangeHint = buildNumericRangeHint(min, max, mode);
      if (rangeHint) return rangeHint;
    }

    // Dynamic character length hint for text / longtext fields
    if (this.type === 'text' || this.type === 'longtext') {
      const { minLength, maxLength } = this.getEffectiveTextLimits();
      const lengthHint = buildTextLengthHint(minLength, maxLength, mode);
      if (lengthHint) return lengthHint;
    }

    const help = this.getHelpText(mode);
    if (help) return help;

    const lbl = this.getLocalizedText(this.label, mode);
    if (mode === 'mr') return `${lbl} टाका`;
    if (mode === 'hin') return `${lbl} दर्ज करें`;
    return `Enter ${lbl}`;
  }

  public getHelpText(mode: BilingualMode): string | undefined {
    if (!this.help) return undefined;
    return this.getLocalizedText(this.help, mode);
  }

  public isVisible(allValues: Record<string, any> = {}): boolean {
    if (!this.raw.visibleIf) return true;
    return Boolean(evaluateJsonLogic(this.raw.visibleIf, allValues));
  }

  public evaluateCustomValidations(
    allValues: Record<string, any>,
    mode: BilingualMode
  ): FieldValidationResult {
    const blockErrors: string[] = [];
    const warnings: string[] = [];

    if (!Array.isArray(this.raw.validations)) {
      return { blockErrors, warnings };
    }

    for (const v of this.raw.validations) {
      const passed = Boolean(evaluateJsonLogic(v.rule, allValues));
      if (!passed) {
        const msg = this.getLocalizedText(v.message, mode);
        if (v.severity === 'WARN') {
          warnings.push(msg);
        } else {
          blockErrors.push(msg);
        }
      }
    }

    return { blockErrors, warnings };
  }

  protected validatePattern(value: string, mode: BilingualMode): string | null {
    const pat = this.raw.pattern;
    if (!pat || !value) return null;

    let regex: RegExp | null = null;
    if (pat.preset && PATTERN_PRESETS[pat.preset]) {
      regex = PATTERN_PRESETS[pat.preset];
    } else if (pat.regex) {
      const normalizedPattern = pat.regex.replace(/\\p\{L\}/g, 'A-Za-z\\u0900-\\u097F');
      regex = new RegExp(normalizedPattern);
    }

    if (regex && !regex.test(value.trim())) {
      if (this.raw.patternMessage) {
        return this.getLocalizedText(this.raw.patternMessage, mode);
      }
      const lbl = this.getLocalizedText(this.label, mode);
      if (mode === 'mr') return `${lbl} चे स्वरूप चुकीचे आहे.`;
      if (mode === 'hin') return `${lbl} का प्रारूप अमान्य है।`;
      return `Invalid format for ${lbl}.`;
    }

    return null;
  }

  public abstract getDefaultValue(): any;

  public validateFull(
    value: any,
    allValues: Record<string, any>,
    mode: BilingualMode
  ): FieldValidationResult {
    if (!this.isVisible(allValues)) {
      return { blockErrors: [], warnings: [] };
    }

    const blockErrors: string[] = [];
    const baseError = this.validate(value, mode, this.required, allValues);
    if (baseError) {
      blockErrors.push(baseError);
    }

    const custom = this.evaluateCustomValidations(
      { ...allValues, [this.varName]: value },
      mode
    );
    blockErrors.push(...custom.blockErrors);

    return {
      blockErrors,
      warnings: custom.warnings,
    };
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    _allValues: Record<string, any> = {}
  ): string | null {
    if (this.type === 'note' || this.type === 'calculated') return null;

    if (enforceRequired) {
      const isEmpty =
        value === undefined ||
        value === null ||
        (typeof value === 'string' && value.trim() === '') ||
        (Array.isArray(value) && value.length === 0);

      if (isEmpty) {
        const lbl = this.getLocalizedText(this.label, mode);
        if (mode === 'mr') return `${lbl} आवश्यक आहे.`;
        if (mode === 'hin') return `${lbl} आवश्यक है।`;
        return `${lbl} is required.`;
      }
    }
    return null;
  }

  protected abstract renderControl(ctx: FieldRenderContext): React.ReactNode;

  public render(ctx: FieldRenderContext): React.ReactNode {
    if (!this.isVisible(ctx.allValues || {})) return null;
    return <React.Fragment key={this.varName}>{this.renderControl(ctx)}</React.Fragment>;
  }
}