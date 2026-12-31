import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext } from './types';
import { FormTextInput } from '../../components/FormTextInput';
import { ThemedText } from '../../components/ThemedText';
import { formatLimit } from '../../utils/validationConfig';

export class NumberField extends FormField {
  public readonly isNumeric: boolean = true;

  public getDefaultValue(): string {
    return this.raw.default !== undefined && this.raw.default !== null
      ? String(this.raw.default)
      : '';
  }

  public sanitizeInput(raw: string): string {
    const { integerOnly } = this.getEffectiveNumericLimits();
    const allowDecimal = this.type === 'decimal' && !integerOnly;
    let cleaned = allowDecimal ? raw.replace(/[^0-9.]/g, '') : raw.replace(/[^0-9]/g, '');
    if (allowDecimal && typeof this.raw.decimals === 'number' && cleaned.includes('.')) {
      const [whole, frac] = cleaned.split('.');
      cleaned = `${whole}.${frac.slice(0, this.raw.decimals)}`;
    }
    return cleaned;
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    allValues: Record<string, any> = {}
  ): string | null {
    const baseErr = super.validate(value, mode, enforceRequired, allValues);
    if (baseErr) return baseErr;

    const rawStr = String(value ?? '').trim();
    if (!rawStr) return null;

    const lbl = this.getLocalizedText(this.label, mode);
    const num = Number(rawStr);
    const { min, max, integerOnly } = this.getEffectiveNumericLimits();

    if (Number.isNaN(num)) {
      if (mode === 'mr') return `${lbl} ही वैध संख्या असावी.`;
      if (mode === 'hin') return `${lbl} एक मान्य संख्या होनी चाहिए।`;
      return `${lbl} must be a valid number.`;
    }

    if (integerOnly && !Number.isInteger(num)) {
      if (mode === 'mr') return `${lbl} ही पूर्ण संख्या असावी.`;
      if (mode === 'hin') return `${lbl} एक पूर्ण संख्या होनी चाहिए।`;
      return `${lbl} must be a whole integer.`;
    }

    if (typeof min === 'number' && num < min) {
      const minStr = formatLimit(min);
      if (mode === 'mr') return `${lbl} किमान ${minStr} असावे.`;
      if (mode === 'hin') return `${lbl} कम से कम ${minStr} होना चाहिए।`;
      return `${lbl} must be at least ${minStr}.`;
    }

    if (typeof max === 'number' && num > max) {
      const maxStr = formatLimit(max);
      if (mode === 'mr') return `${lbl} कमाल ${maxStr} पेक्षा जास्त नसावे.`;
      if (mode === 'hin') return `${lbl} अधिकतम ${maxStr} से अधिक नहीं हो सकता।`;
      return `${lbl} cannot exceed ${maxStr}.`;
    }

    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    return (
      <View style={styles.fieldWrapper}>
        <FormTextInput
          field={this}
          bilingualMode={ctx.bilingualMode}
          value={ctx.value !== undefined && ctx.value !== null ? String(ctx.value) : ''}
          onChange={ctx.onChange}
          error={ctx.error}
          warning={ctx.warning}
        />
        {ctx.error && (
          <ThemedText variant="caption" style={[styles.feedbackText, { color: ctx.colors.error }]}>
            {ctx.error}
          </ThemedText>
        )}
        {!ctx.error && ctx.warning && (
          <ThemedText variant="caption" style={[styles.feedbackText, { color: '#D97706' }]}>
            ⚠ {ctx.warning}
          </ThemedText>
        )}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  fieldWrapper: {
    width: '100%',
    marginBottom: 14,
  },
  feedbackText: {
    marginTop: 4,
    lineHeight: 18,
  },
});