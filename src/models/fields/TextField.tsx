import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext } from './types';
import { FormTextInput } from '../../components/FormTextInput';
import { ThemedText } from '../../components/ThemedText';

export class TextField extends FormField {
  public readonly isNumeric: boolean = false;

  public getDefaultValue(): string {
    return typeof this.raw.default === 'string' ? this.raw.default : '';
  }

  public sanitizeInput(raw: string): string {
    return raw;
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    allValues: Record<string, any> = {}
  ): string | null {
    const baseErr = super.validate(value, mode, enforceRequired, allValues);
    if (baseErr) return baseErr;

    const str = String(value ?? '').trim();
    if (!str) return null;

    const lbl = this.getLocalizedText(this.label, mode);
    if (this.raw.minLength && str.length < this.raw.minLength) {
      if (mode === 'mr') return `${lbl} किमान ${this.raw.minLength} अक्षरांचे असावे.`;
      if (mode === 'hin') return `${lbl} कम से कम ${this.raw.minLength} अक्षरों का होना चाहिए।`;
      return `${lbl} must be at least ${this.raw.minLength} characters.`;
    }
    if (this.raw.maxLength && str.length > this.raw.maxLength) {
      if (mode === 'mr') return `${lbl} कमाल ${this.raw.maxLength} अक्षरांपेक्षा जास्त नसावे.`;
      if (mode === 'hin') return `${lbl} अधिकतम ${this.raw.maxLength} अक्षरों से अधिक नहीं हो सकता।`;
      return `${lbl} cannot exceed ${this.raw.maxLength} characters.`;
    }

    const patErr = this.validatePattern(str, mode);
    if (patErr) return patErr;

    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    return (
      <View style={styles.fieldWrapper}>
        <FormTextInput
          field={this}
          bilingualMode={ctx.bilingualMode}
          value={ctx.value ?? ''}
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