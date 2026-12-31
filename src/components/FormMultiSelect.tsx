import React, { useState } from 'react';
import { View, Pressable, Modal, ScrollView, TextInput, StyleSheet } from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';
import { SelectOptionItem } from './FormRadioGroup';

interface FormMultiSelectProps {
  label: string;
  helpText?: string;
  options: SelectOptionItem[];
  value: string[];
  onChange: (val: string[]) => void;
  maxSelect?: number;
  inlineCheckboxes?: boolean;
  error?: string;
  warning?: string;
}

export const FormMultiSelect: React.FC<FormMultiSelectProps> = ({
  label,
  helpText,
  options,
  value = [],
  onChange,
  maxSelect,
  inlineCheckboxes = false,
  error,
  warning,
}) => {
  const { colors, typography } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const toggleItem = (itemValue: string) => {
    const exists = value.includes(itemValue);
    if (exists) {
      onChange(value.filter((v) => v !== itemValue));
    } else {
      if (maxSelect && value.length >= maxSelect) return;
      onChange([...value, itemValue]);
    }
  };

  const filtered = options.filter((o) =>
    o.label.toLowerCase().includes(query.trim().toLowerCase())
  );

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

      {inlineCheckboxes ? (
        <View style={{ gap: 8 }}>
          {options.map((opt) => {
            const checked = value.includes(opt.value);
            return (
              <Pressable
                key={opt.value}
                onPress={() => toggleItem(opt.value)}
                style={[
                  styles.checkRow,
                  {
                    backgroundColor: checked ? colors.primarySoft : colors.inputBg,
                    borderColor: checked ? colors.primary : error ? colors.error : colors.border,
                  },
                ]}
              >
                <View
                  style={[
                    styles.checkboxBox,
                    {
                      borderColor: checked ? colors.primary : colors.textSecondary,
                      backgroundColor: checked ? colors.primary : 'transparent',
                    },
                  ]}
                >
                  {checked && <ThemedText style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>✓</ThemedText>}
                </View>
                <ThemedText style={{ fontWeight: checked ? '700' : '400', flex: 1 }}>
                  {opt.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <>
          <Pressable
            onPress={() => setOpen(true)}
            style={[
              styles.trigger,
              {
                backgroundColor: colors.inputBg,
                borderColor: error ? colors.error : colors.border,
              },
            ]}
          >
            {value.length === 0 ? (
              <ThemedText style={{ color: colors.textSecondary, flex: 1 }}>
                Select one or more options...
              </ThemedText>
            ) : (
              <View style={styles.chipsWrap}>
                {value.map((val) => {
                  const found = options.find((o) => o.value === val);
                  return (
                    <View
                      key={val}
                      style={[styles.chip, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}
                    >
                      <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
                        {found?.label || val}
                      </ThemedText>
                    </View>
                  );
                })}
              </View>
            )}
            <ThemedText variant="caption" style={{ color: colors.textSecondary, marginLeft: 8 }}>
              ▼
            </ThemedText>
          </Pressable>

          <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
            <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
              <Pressable
                style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={(e) => e.stopPropagation()}
              >
                <ThemedText variant="subheading" style={{ marginBottom: 10 }}>
                  {label}
                </ThemedText>

                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search options..."
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.searchInput,
                    {
                      color: colors.text,
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      fontFamily: typography.bodyFont,
                    },
                  ]}
                />

                <ScrollView style={{ maxHeight: 280 }}>
                  {filtered.map((opt) => {
                    const checked = value.includes(opt.value);
                    return (
                      <Pressable
                        key={opt.value}
                        onPress={() => toggleItem(opt.value)}
                        style={[
                          styles.modalRow,
                          {
                            backgroundColor: checked ? colors.primarySoft : 'transparent',
                            borderBottomColor: colors.divider,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.checkboxBox,
                            {
                              borderColor: checked ? colors.primary : colors.textSecondary,
                              backgroundColor: checked ? colors.primary : 'transparent',
                            },
                          ]}
                        >
                          {checked && (
                            <ThemedText style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>✓</ThemedText>
                          )}
                        </View>
                        <ThemedText style={{ fontWeight: checked ? '700' : '400', flex: 1 }}>
                          {opt.label}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <Pressable
                  onPress={() => setOpen(false)}
                  style={[styles.doneBtn, { backgroundColor: colors.primary }]}
                >
                  <ThemedText style={{ color: '#FFF', fontWeight: '700' }}>
                    Done ({value.length} selected)
                  </ThemedText>
                </Pressable>
              </Pressable>
            </Pressable>
          </Modal>
        </>
      )}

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
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 9,
    borderWidth: 1,
    gap: 10,
  },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    minHeight: 46,
    borderRadius: 8,
    borderWidth: 1,
  },
  chipsWrap: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, borderWidth: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    gap: 10,
  },
  doneBtn: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 8,
    alignItems: 'center',
  },
});