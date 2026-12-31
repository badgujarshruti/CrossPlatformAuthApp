import React from 'react';
import { View, TextInput, Platform, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { ThemedText } from './ThemedText';
import type { TextField } from '../models/fields/TextField';
import type { NumberField } from '../models/fields/NumberField';
import type { BilingualMode } from '../models/fields/types';

interface FormTextInputProps {
  field: TextField | NumberField;
  value: string;
  onChange: (varName: string, newValue: string) => void;
  bilingualMode: BilingualMode;
  multiline?: boolean;
  secureTextEntry?: boolean;
  editable?: boolean;
  error?: string;
  warning?: string;
}

export const FormTextInput: React.FC<FormTextInputProps> = ({
  field,
  value,
  onChange,
  bilingualMode,
  multiline = false,
  secureTextEntry = false,
  editable = true,
  error,
}) => {
  const { colors, typography } = useTheme();
  const displayLabel = field.getDisplayLabel(bilingualMode);

  return (
    <View style={styles.container}>
      {Boolean(displayLabel) && (
        <ThemedText variant="caption" style={[styles.label, { color: colors.text }]}>
          {displayLabel}
        </ThemedText>
      )}

      <TextInput
        value={value}
        onChangeText={(raw) => onChange(field.varName, field.sanitizeInput(raw))}
        placeholder={field.getDisplayPlaceholder(bilingualMode)}
        placeholderTextColor={colors.textSecondary}
        keyboardType={field.isNumeric ? 'numeric' : 'default'}
        multiline={multiline}
        numberOfLines={multiline ? 3 : 1}
        secureTextEntry={secureTextEntry}
        editable={editable}
        style={[
          styles.input,
          Platform.OS === 'web' && ({ width: '100%', boxSizing: 'border-box', outlineStyle: 'none' } as any),
          multiline && { minHeight: 80, textAlignVertical: 'top' },
          !editable && { backgroundColor: colors.surfaceAlt, color: colors.textSecondary },
          {
            color: colors.text,
            backgroundColor: editable ? colors.inputBg : colors.surfaceAlt,
            borderColor: error ? colors.error : colors.border,
            fontFamily: typography.bodyFont,
            fontSize: 14.5 * typography.scale,
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  label: {
    fontWeight: '600',
    marginBottom: 6,
    lineHeight: 19,
  },
  input: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
  },
});