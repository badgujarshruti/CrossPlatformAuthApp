import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';

export interface SelectOptionItem {
  value: string;
  label: string;
}

interface FormRadioGroupProps {
  label: string;
  helpText?: string;
  options: SelectOptionItem[];
  value: string;
  onChange: (val: string) => void;
  error?: string;
  warning?: string;
}

export const FormRadioGroup: React.FC<FormRadioGroupProps> = ({
  label,
  helpText,
  options,
  value,
  onChange,
  error,
  warning,
}) => {
  const { colors } = useTheme();

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="caption" style={styles.label}>
        {label}
      </ThemedText>
      {helpText && (
        <ThemedText variant="caption" style={{ color: colors.textSecondary, marginBottom: 6 }}>
          {helpText}
        </ThemedText>
      )}

      <View style={styles.list}>
        {options.map((opt) => {
          const selected = value === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onChange(opt.value)}
              style={[
                styles.optionRow,
                {
                  backgroundColor: selected ? colors.primarySoft : colors.inputBg,
                  borderColor: selected ? colors.primary : error ? colors.error : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.outerCircle,
                  { borderColor: selected ? colors.primary : colors.textSecondary },
                ]}
              >
                {selected && <View style={[styles.innerDot, { backgroundColor: colors.primary }]} />}
              </View>
              <ThemedText style={{ fontWeight: selected ? '700' : '400', flex: 1 }}>
                {opt.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {error && (
        <ThemedText variant="caption" style={{ color: colors.error, marginTop: 5 }}>
          {error}
        </ThemedText>
      )}
      {!error && warning && (
        <ThemedText variant="caption" style={{ color: '#D97706', marginTop: 5 }}>
          ⚠ {warning}
        </ThemedText>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { fontWeight: '600', marginBottom: 6 },
  list: { gap: 8 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 9,
    borderWidth: 1,
    gap: 10,
  },
  outerCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  innerDot: { width: 10, height: 10, borderRadius: 5 },
});