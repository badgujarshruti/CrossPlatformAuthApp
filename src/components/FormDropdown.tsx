import React, { useState, useMemo } from 'react';
import {
  View,
  Pressable,
  Modal,
  TextInput,
  FlatList,
  Platform,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { ThemedText } from './ThemedText';
import { SelectField } from '../models/fields/SelectField';
import { BilingualMode } from '../models/fields/types';

interface FormDropdownProps {
  /** Child class instance inheriting from FormField */
  field: SelectField;
  /** Current selected value */
  value: string;
  /** Callback when an option is selected */
  onChange: (varName: string, newValue: string) => void;
  /** Active language/bilingual mode */
  bilingualMode: BilingualMode;
  /** Optional validation error message */
  error?: string;
}

export const FormDropdown: React.FC<FormDropdownProps> = ({
  field,
  value,
  onChange,
  bilingualMode,
  error,
}) => {
  const { colors, typography } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const displayLabel = field.getDisplayLabel(bilingualMode);

  const options = useMemo(
    () => field.getLocalizedOptions(bilingualMode),
    [field, bilingualMode]
  );

  const selectedOption = useMemo(
    () => field.getSelectedOption(value, bilingualMode),
    [field, value, bilingualMode]
  );

  const filteredOptions = useMemo(
    () => field.filterOptions(options, searchQuery),
    [field, options, searchQuery]
  );

  const placeholderText = useMemo(() => {
    if (field.raw.placeholder) {
      return field.getLocalizedText(field.raw.placeholder, bilingualMode);
    }
    const cleanLabel = field.getLocalizedText(field.label, bilingualMode);
    if (bilingualMode === 'mr') return `${cleanLabel} निवडा`;
    if (bilingualMode === 'hin') return `${cleanLabel} चुनें`;
    return `Select ${cleanLabel}`;
  }, [field, bilingualMode]);

  const searchPlaceholder =
    bilingualMode === 'mr'
      ? 'पर्याय शोधा...'
      : bilingualMode === 'hin'
      ? 'विकल्प खोजें...'
      : 'Search options...';

  const emptySearchText =
    bilingualMode === 'mr'
      ? 'कोणतेही जुळणारे पर्याय आढळले नाहीत'
      : bilingualMode === 'hin'
      ? 'कोई मिलता-जुलता विकल्प नहीं मिला'
      : 'No matching options found';

  const handleOpen = () => {
    setSearchQuery('');
    setIsOpen(true);
  };

  const handleSelect = (optionKey: string) => {
    onChange(field.varName, optionKey);
    setIsOpen(false);
    setSearchQuery('');
  };

  return (
    <View style={styles.container}>
      {Boolean(displayLabel) && (
        <ThemedText variant="caption" style={[styles.label, { color: colors.text }]}>
          {displayLabel}
        </ThemedText>
      )}

      {/* Dropdown Trigger */}
      <Pressable
        onPress={handleOpen}
        style={[
          styles.trigger,
          Platform.OS === 'web' && ({ width: '100%', boxSizing: 'border-box' } as any),
          {
            backgroundColor: colors.inputBg,
            borderColor: error ? colors.error : isOpen ? colors.primary : colors.border,
          },
        ]}
      >
        <ThemedText
          numberOfLines={1}
          style={{
            color: selectedOption ? colors.text : colors.textSecondary,
            fontFamily: typography.bodyFont,
            fontSize: 14.5 * typography.scale,
            flex: 1,
          }}
        >
          {selectedOption ? selectedOption.display : placeholderText}
        </ThemedText>

        <ThemedText style={{ color: colors.textSecondary, fontSize: 12, marginLeft: 8 }}>
          {isOpen ? '▲' : '▼'}
        </ThemedText>
      </Pressable>

      {/* Reusable Modal Picker */}
      <Modal
        visible={isOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsOpen(false)}
      >
        <Pressable style={styles.backdrop} onPress={() => setIsOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.divider }]}>
              <ThemedText variant="subheading" style={{ fontSize: 15, flex: 1 }}>
                {displayLabel}
              </ThemedText>
              <Pressable onPress={() => setIsOpen(false)} style={{ padding: 4 }}>
                <ThemedText style={{ color: colors.textSecondary, fontWeight: '700' }}>
                  ✕
                </ThemedText>
              </Pressable>
            </View>

            {options.length > 6 && (
              <View style={[styles.searchWrapper, { borderBottomColor: colors.divider }]}>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={searchPlaceholder}
                  placeholderTextColor={colors.textSecondary}
                  style={[
                    styles.searchInput,
                    Platform.OS === 'web' && ({ width: '100%', boxSizing: 'border-box' } as any),
                    {
                      color: colors.text,
                      backgroundColor: colors.inputBg,
                      borderColor: colors.border,
                      fontFamily: typography.bodyFont,
                    },
                  ]}
                />
              </View>
            )}

            <FlatList
              data={filteredOptions}
              keyExtractor={(item) => item.key}
              style={{ maxHeight: 320 }}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                <View style={{ padding: 20, alignItems: 'center' }}>
                  <ThemedText variant="caption">{emptySearchText}</ThemedText>
                </View>
              }
              renderItem={({ item }) => {
                const isSelected = item.key === value;
                return (
                  <Pressable
                    onPress={() => handleSelect(item.key)}
                    style={[
                      styles.optionRow,
                      isSelected && { backgroundColor: colors.primarySoft },
                    ]}
                  >
                    <ThemedText
                      style={{
                        color: isSelected ? colors.primary : colors.text,
                        fontFamily: typography.bodyFont,
                        fontWeight: isSelected ? '700' : '400',
                        fontSize: 14.5 * typography.scale,
                        flex: 1,
                      }}
                    >
                      {item.display}
                    </ThemedText>
                    {isSelected ? (
                      <ThemedText style={{ color: colors.primary, fontWeight: '700', marginLeft: 8 }}>
                        ✓
                      </ThemedText>
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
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
  trigger: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    minHeight: 44,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  searchWrapper: {
    padding: 10,
    borderBottomWidth: 1,
  },
  searchInput: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  optionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
});