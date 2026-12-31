import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext, RawFieldJSON } from './types';
import { ThemedText } from '../../components/ThemedText';
import { FormFieldFactory } from './FormFieldFactory';

export class RepeatGroupField extends FormField {
  private subFieldTemplates: FormField[];

  constructor(raw: RawFieldJSON) {
    super(raw);
    this.subFieldTemplates = FormFieldFactory.createAll(raw.fields || []);
  }

  private buildEmptyRow(): Record<string, any> {
    const row: Record<string, any> = {};
    this.subFieldTemplates.forEach((f) => {
      row[f.varName] = f.getDefaultValue();
    });
    return row;
  }

  public getDefaultValue(): Record<string, any>[] {
    const minRows = this.raw.minRows ?? 1;
    return Array.from({ length: minRows }, () => this.buildEmptyRow());
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    allValues: Record<string, any> = {}
  ): string | null {
    const rows: Record<string, any>[] = Array.isArray(value) ? value : [];
    const minRows = this.raw.minRows ?? (enforceRequired ? 1 : 0);

    if (rows.length < minRows) {
      return `Please add at least ${minRows} entry for ${this.getLocalizedText(this.label, mode)}.`;
    }
    if (this.raw.maxRows && rows.length > this.raw.maxRows) {
      return `Maximum ${this.raw.maxRows} entries allowed.`;
    }

    for (let i = 0; i < rows.length; i++) {
      const rowValues = { ...allValues, ...rows[i] };
      for (const subField of this.subFieldTemplates) {
        if (!subField.isVisible(rowValues)) continue;
        const subErr = subField.validate(rows[i][subField.varName], mode, subField.required, rowValues);
        if (subErr) {
          return `Member #${i + 1}: ${subErr}`;
        }
      }
    }

    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    const { colors, typography, bilingualMode } = ctx;
    const rows: Record<string, any>[] = Array.isArray(ctx.value) ? ctx.value : [];
    const minRows = this.raw.minRows ?? 1;
    const maxRows = this.raw.maxRows ?? 30;

    const addRow = () => {
      if (rows.length >= maxRows) return;
      ctx.onChange(this.varName, [...rows, this.buildEmptyRow()]);
    };

    const removeRow = (index: number) => {
      if (rows.length <= minRows) return;
      ctx.onChange(
        this.varName,
        rows.filter((_, idx) => idx !== index)
      );
    };

    const updateRowField = (rowIndex: number, subVarName: string, newSubVal: any) => {
      const updated = rows.map((r, idx) =>
        idx === rowIndex ? { ...r, [subVarName]: newSubVal } : r
      );
      ctx.onChange(this.varName, updated);
    };

    const addLabel = this.raw.addButtonLabel
      ? this.getLocalizedText(this.raw.addButtonLabel, bilingualMode)
      : 'Add Item';

    return (
      <View style={styles.wrapper}>
        <View style={styles.headerRow}>
          <ThemedText variant="caption" style={{ fontWeight: '700', flex: 1 }}>
            {this.getDisplayLabel(bilingualMode)} ({rows.length})
          </ThemedText>
        </View>

        {rows.map((rowData, rowIndex) => {
          const mergedRowScope = { ...(ctx.allValues || {}), ...rowData };
          return (
            <View
              key={rowIndex}
              style={[
                styles.rowCard,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <View style={[styles.rowHeader, { borderBottomColor: colors.divider }]}>
                <ThemedText variant="caption" style={{ fontWeight: '700', color: colors.primary }}>
                  #{rowIndex + 1} {rowData.member_name ? `— ${rowData.member_name}` : ''}
                </ThemedText>
                {rows.length > minRows && (
                  <Pressable onPress={() => removeRow(rowIndex)}>
                    <ThemedText variant="caption" style={{ color: colors.error, fontWeight: '700' }}>
                      ✕ Remove
                    </ThemedText>
                  </Pressable>
                )}
              </View>

              {this.subFieldTemplates.map((subField) =>
                subField.render({
                  bilingualMode,
                  value: rowData[subField.varName],
                  allValues: mergedRowScope,
                  onChange: (subKey, subVal) => updateRowField(rowIndex, subKey, subVal),
                  colors,
                  typography,
                })
              )}
            </View>
          );
        })}

        {rows.length < maxRows && (
          <Pressable
            onPress={addRow}
            style={[styles.addBtn, { borderColor: colors.primary, backgroundColor: colors.primarySoft }]}
          >
            <ThemedText style={{ color: colors.primary, fontWeight: '700', fontSize: 14 }}>
              + {addLabel}
            </ThemedText>
          </Pressable>
        )}

        {ctx.error && (
          <ThemedText variant="caption" style={{ color: colors.error, marginTop: 6 }}>
            {ctx.error}
          </ThemedText>
        )}
        {!ctx.error && ctx.warning && (
          <ThemedText variant="caption" style={{ color: '#D97706', marginTop: 6 }}>
            ⚠ {ctx.warning}
          </ThemedText>
        )}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  wrapper: { marginBottom: 18 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  rowCard: { padding: 14, borderRadius: 10, borderWidth: 1, marginBottom: 12 },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 8,
    marginBottom: 12,
    borderBottomWidth: 1,
  },
  addBtn: {
    paddingVertical: 11,
    borderRadius: 9,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
});