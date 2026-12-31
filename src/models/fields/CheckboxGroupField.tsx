import React from 'react';
import { View } from 'react-native';
import { FormField } from './FormField';
import { BilingualMode, CheckboxGroupValue, FieldRenderContext } from './types';
import { FormCheckboxGroup } from '../../components/FormCheckboxGroup';
import { FormMultiSelect } from '../../components/FormMultiSelect';
import { ThemedText } from '../../components/ThemedText';

export class CheckboxGroupField extends FormField {
  private isV1KgMode(): boolean {
    return this.type === 'checkbox_group' || Boolean(this.raw.hasQuantityInput);
  }

  public getDefaultValue(): any {
    if (this.isV1KgMode()) {
      const initial: CheckboxGroupValue = {};
      this.options.forEach((opt) => {
        initial[opt.value] = { checked: false, kg: '' };
      });
      return initial;
    }
    return [];
  }

  public getLocalizedOptions(mode: BilingualMode): { key: string; display: string }[] {
    return this.options.map((opt) => ({
      key: opt.value,
      display: this.getLocalizedText(opt.label, mode),
    }));
  }

  public toggleItem(currentMap: CheckboxGroupValue, key: string): CheckboxGroupValue {
    const existing = currentMap[key] || { checked: false, kg: '' };
    return {
      ...currentMap,
      [key]: { ...existing, checked: !existing.checked },
    };
  }

  public updateItemQuantity(currentMap: CheckboxGroupValue, key: string, rawKg: string): CheckboxGroupValue {
    const cleaned = rawKg.replace(/[^0-9.]/g, '');
    const existing = currentMap[key] || { checked: true, kg: '' };
    return {
      ...currentMap,
      [key]: { ...existing, kg: cleaned },
    };
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    _allValues: Record<string, any> = {}
  ): string | null {
    if (this.isV1KgMode()) {
      const groupVal = (value || {}) as CheckboxGroupValue;
      const selectedKeys = Object.keys(groupVal).filter((k) => groupVal[k]?.checked);

      if (enforceRequired && selectedKeys.length === 0) {
        return `Please select at least one option for ${this.getLocalizedText(this.label, mode)}.`;
      }

      for (const key of selectedKeys) {
        const kgStr = String(groupVal[key]?.kg ?? '').trim();
        const kgNum = Number(kgStr);
        if (!kgStr || Number.isNaN(kgNum) || kgNum <= 0) {
          return `Please enter a valid weight (in KG) for "${key}".`;
        }
      }
      return null;
    }

    const arr: string[] = Array.isArray(value) ? value : [];
    const minSel = this.raw.minSelect ?? (enforceRequired ? 1 : 0);

    if (arr.length < minSel) {
      return `Please select at least ${minSel} option${minSel === 1 ? '' : 's'} for ${this.getLocalizedText(
        this.label,
        mode
      )}.`;
    }
    if (this.raw.maxSelect && arr.length > this.raw.maxSelect) {
      return `You can select at most ${this.raw.maxSelect} options.`;
    }
    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    if (this.isV1KgMode()) {
      return (
        <View>
          <FormCheckboxGroup
            field={this}
            bilingualMode={ctx.bilingualMode}
            value={ctx.value || this.getDefaultValue()}
            onChange={ctx.onChange}
          />
          {ctx.error && (
            <ThemedText variant="caption" style={{ color: ctx.colors.error, marginTop: -10, marginBottom: 12 }}>
              {ctx.error}
            </ThemedText>
          )}
        </View>
      );
    }

    const localizedOptions = this.options.map((opt) => ({
      value: opt.value,
      label: this.getLocalizedText(opt.label, ctx.bilingualMode),
    }));

    return (
      <FormMultiSelect
        label={this.getDisplayLabel(ctx.bilingualMode)}
        helpText={this.getHelpText(ctx.bilingualMode)}
        options={localizedOptions}
        value={Array.isArray(ctx.value) ? ctx.value : []}
        onChange={(val) => ctx.onChange(this.varName, val)}
        maxSelect={this.raw.maxSelect}
        inlineCheckboxes={this.type === 'checkboxes'}
        error={ctx.error}
        warning={ctx.warning}
      />
    );
  }
}