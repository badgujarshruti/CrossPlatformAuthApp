import React, { useMemo } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { ThemedText } from './ThemedText';
import { SelectField } from '../models/fields/SelectField';
import { FormDropdown } from './FormDropdown';

interface DropdownOption<T extends string> {
  label: string;
  value: T;
}

interface SettingsDropdownProps<T extends string> {
  label: string;
  description?: string;
  value: T;
  options: DropdownOption<T>[];
  onSelect: (value: T) => void;
}

export function SettingsDropdown<T extends string>({
  label,
  description,
  value,
  options,
  onSelect,
}: SettingsDropdownProps<T>) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const isMobile = width < 640;

  // Instantiate SelectField Child Class (inheriting from FormField Parent Class)
  const selectFieldInstance = useMemo(() => {
    const instance = new SelectField({
      id: `settings_${label}`,
      type: 'select',
      label,
      placeholder: `Select ${label}...`,
      required: false,
      varName: label,
      options: options.map((o) => o.value),
    });

    const mappedOptions = options.map((o) => ({ key: o.value, display: o.label }));
    instance.getLocalizedOptions = () => mappedOptions;
    return instance;
  }, [label, options]);

  return (
    <View style={[styles.wrapper, { borderBottomColor: colors.divider }]}>
      <View style={[styles.row, isMobile && styles.rowMobile]}>
        <View style={isMobile ? styles.labelColMobile : styles.labelCol}>
          <ThemedText style={{ fontWeight: '600' }}>{label}</ThemedText>
          {description ? (
            <ThemedText variant="caption" style={{ marginTop: 3 }}>
              {description}
            </ThemedText>
          ) : null}
        </View>

        <View style={isMobile ? styles.dropdownMobile : styles.dropdownDesktop}>
          <FormDropdown
            field={selectFieldInstance}
            value={value}
            bilingualMode="en"
            onChange={(_, selectedVal) => onSelect(selectedVal as T)}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  rowMobile: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 10,
  },
  labelCol: {
    flex: 1,
  },
  labelColMobile: {
    width: '100%',
  },
  dropdownDesktop: {
    width: 250,
  },
  dropdownMobile: {
    width: '100%',
  },
});