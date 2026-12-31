import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FormField } from './FormField';
import { FieldRenderContext } from './types';
import { ThemedText } from '../../components/ThemedText';

export class HardwarePlaceholderField extends FormField {
  public getDefaultValue(): any {
    return null;
  }

  public validate(): string | null {
    // Temporarily non-blocking until Step 4 hardware drivers are attached
    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    const { colors } = ctx;
    return (
      <View style={[styles.box, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
        <ThemedText variant="caption" style={{ fontWeight: '700' }}>
          {this.getDisplayLabel(ctx.bilingualMode)}
        </ThemedText>
        <ThemedText variant="caption" style={{ color: colors.textSecondary, marginTop: 4 }}>
          [{this.type.toUpperCase()} control — ready for Step 4 hardware wiring]
        </ThemedText>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  box: { padding: 12, borderRadius: 9, borderWidth: 1, marginBottom: 14 },
});