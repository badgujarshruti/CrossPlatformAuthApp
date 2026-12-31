import React from 'react';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext } from './types';
import { FormMatrixGrid } from '../../components/FormMatrixGrid';

export class MatrixField extends FormField {
  public getDefaultValue(): Record<string, string> {
    return {};
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    _allValues: Record<string, any> = {}
  ): string | null {
    const valMap: Record<string, string> = value && typeof value === 'object' ? value : {};
    const rows = this.raw.rows || [];

    if (enforceRequired || this.raw.requireAllRows) {
      const missingRow = rows.find((r) => !valMap[r.id]);
      if (missingRow) {
        return `Please select an option for "${this.getLocalizedText(missingRow.label, mode)}".`;
      }
    }
    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    const rows = (this.raw.rows || []).map((r) => ({
      id: r.id,
      label: this.getLocalizedText(r.label, ctx.bilingualMode),
    }));

    const cols = (this.raw.columns?.options || []).map((c) => ({
      value: c.value,
      label: this.getLocalizedText(c.label, ctx.bilingualMode),
    }));

    return (
      <FormMatrixGrid
        label={this.getDisplayLabel(ctx.bilingualMode)}
        rows={rows}
        columns={cols}
        value={ctx.value || {}}
        onChange={(val) => ctx.onChange(this.varName, val)}
        error={ctx.error}
      />
    );
  }
}