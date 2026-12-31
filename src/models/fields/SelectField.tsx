import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext } from './types';
import { FormDropdown } from '../../components/FormDropdown';
import { FormRadioGroup } from '../../components/FormRadioGroup';
import { ThemedText } from '../../components/ThemedText';

export interface LocalizedOption {
  key: string;
  display: string;
}

export class SelectField extends FormField {
  public getDefaultValue(): string {
    return typeof this.raw.default === 'string' ? this.raw.default : '';
  }

  public getLocalizedOptions(mode: BilingualMode, allValues?: Record<string, any>): LocalizedOption[] {
    const parentField = this.raw.parentField;
    const parentValue = parentField && allValues ? allValues[parentField] : undefined;

    const filtered = parentField
      ? this.options.filter((opt) => opt.parent === parentValue)
      : this.options;

    return filtered.map((opt) => ({
      key: opt.value,
      display: this.getLocalizedText(opt.label, mode),
    }));
  }

  public getSelectedOption(value: string, mode: BilingualMode): LocalizedOption | undefined {
    return this.getLocalizedOptions(mode).find((o) => o.key === value);
  }

  public filterOptions(options: LocalizedOption[], query: string): LocalizedOption[] {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.display.toLowerCase().includes(q) || o.key.toLowerCase().includes(q)
    );
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    if (this.type === 'radio') {
      const radioOptions = this.getLocalizedOptions(ctx.bilingualMode, ctx.allValues).map((opt) => ({
        value: opt.key,
        label: opt.display,
      }));
      return (
        <View style={styles.fieldWrapper}>
          <FormRadioGroup
            label={this.getDisplayLabel(ctx.bilingualMode)}
            helpText={this.getHelpText(ctx.bilingualMode)}
            options={radioOptions}
            value={ctx.value ?? ''}
            onChange={(val) => ctx.onChange(this.varName, val)}
            error={ctx.error}
            warning={ctx.warning}
          />
        </View>
      );
    }

    const activeField = (() => {
      if (!this.raw.parentField) return this;
      const scopedOptions = this.getLocalizedOptions(ctx.bilingualMode, ctx.allValues);
      const scopedProxy = Object.create(this) as SelectField;
      scopedProxy.getLocalizedOptions = () => scopedOptions;
      return scopedProxy;
    })();

    return (
      <View style={styles.fieldWrapper}>
        <FormDropdown
          field={activeField}
          bilingualMode={ctx.bilingualMode}
          value={ctx.value ?? ''}
          onChange={ctx.onChange}
          error={ctx.error}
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