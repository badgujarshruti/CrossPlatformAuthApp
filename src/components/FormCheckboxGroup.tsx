import React, { useMemo } from 'react';
import { View, Pressable, TextInput, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { ThemedText } from './ThemedText';
import { CheckboxGroupField } from '../models/fields/CheckboxGroupField';
import { CheckboxGroupValue, BilingualMode } from '../models/fields/types';

interface FormCheckboxGroupProps {
  field: CheckboxGroupField;
  value: CheckboxGroupValue;
  onChange: (varName: string, newValue: CheckboxGroupValue) => void;
  bilingualMode: BilingualMode;
}

export const FormCheckboxGroup: React.FC<FormCheckboxGroupProps> = ({
  field,
  value,
  onChange,
  bilingualMode,
}) => {
  const { colors, typography } = useTheme();
  const currentMap = value || {};

  const options = useMemo(
    () => field.getLocalizedOptions(bilingualMode),
    [field, bilingualMode]
  );

  return (
    <View style={{ gap: 8 }}>
      {options.map((opt) => {
        const itemState = currentMap[opt.key] || { checked: false, kg: '' };
        return (
          <View
            key={opt.key}
            style={[
              styles.row,
              {
                borderColor: itemState.checked ? colors.primary : colors.border,
                backgroundColor: itemState.checked ? colors.primarySoft : colors.inputBg,
              },
            ]}
          >
            <Pressable
              onPress={() => onChange(field.varName, field.toggleItem(currentMap, opt.key))}
              style={styles.left}
            >
              <View
                style={[
                  styles.box,
                  {
                    borderColor: itemState.checked ? colors.primary : colors.border,
                    backgroundColor: itemState.checked ? colors.primary : 'transparent',
                  },
                ]}
              >
                {itemState.checked ? (
                  <ThemedText style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>
                    ✓
                  </ThemedText>
                ) : null}
              </View>
              <ThemedText
                style={{
                  flex: 1,
                  fontSize: 14 * typography.scale,
                  fontWeight: itemState.checked ? '600' : '400',
                }}
              >
                {opt.display}
              </ThemedText>
            </Pressable>

            {itemState.checked && (
              <TextInput
                placeholder="KG"
                placeholderTextColor={colors.textSecondary}
                value={itemState.kg}
                onChangeText={(t) =>
                  onChange(field.varName, field.updateItemQuantity(currentMap, opt.key, t))
                }
                keyboardType="numeric"
                style={[
                  styles.kgInput,
                  {
                    color: colors.text,
                    backgroundColor: colors.surface,
                    borderColor: colors.primary,
                    fontFamily: typography.bodyFont,
                  },
                ]}
              />
            )}
          </View>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  box: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kgInput: {
    width: 78,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    textAlign: 'center',
    fontSize: 13,
  },
});