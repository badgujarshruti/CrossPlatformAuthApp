import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FormField } from './FormField';
import { FieldRenderContext } from './types';
import { ThemedText } from '../../components/ThemedText';
import { evaluateJsonLogic } from '../../utils/jsonLogicEngine';

export class NoteAndCalculatedField extends FormField {
  public getDefaultValue(): any {
    return null;
  }

  public computeValue(allValues: Record<string, any>): any {
    if (this.type !== 'calculated' || !this.raw.expression) return null;
    const result = evaluateJsonLogic(this.raw.expression, allValues);
    if (typeof result === 'number' && typeof this.raw.decimals === 'number') {
      return Number(result.toFixed(this.raw.decimals));
    }
    return result;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    const { colors } = ctx;

    if (this.type === 'note') {
      return (
        <View
          style={[
            styles.noteBox,
            { backgroundColor: colors.primarySoft, borderLeftColor: colors.primary },
          ]}
        >
          <ThemedText style={{ fontSize: 14, lineHeight: 21 }}>
            ℹ️ {this.getLocalizedText(this.label, ctx.bilingualMode)}
          </ThemedText>
        </View>
      );
    }

    // Calculated read-only field
    const computed = this.computeValue(ctx.allValues || {});
    const displayVal =
      computed === null || computed === undefined || Number.isNaN(computed)
        ? '—'
        : String(computed);

    return (
      <View
        style={[
          styles.calcBox,
          { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
        ]}
      >
        <ThemedText variant="caption" style={{ fontWeight: '600', color: colors.textSecondary }}>
          {this.getLocalizedText(this.label, ctx.bilingualMode)} (Auto-Calculated)
        </ThemedText>
        <ThemedText style={{ fontSize: 18, fontWeight: '700', color: colors.primary, marginTop: 4 }}>
          {displayVal}
        </ThemedText>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  noteBox: {
    padding: 14,
    borderRadius: 10,
    borderLeftWidth: 4,
    marginBottom: 16,
  },
  calcBox: {
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 16,
  },
});