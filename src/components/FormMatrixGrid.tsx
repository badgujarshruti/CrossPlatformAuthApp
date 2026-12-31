import React from 'react';
import { View, Pressable, ScrollView, StyleSheet } from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';
import { SelectOptionItem } from './FormRadioGroup';

export interface MatrixRowItem {
  id: string;
  label: string;
}

interface FormMatrixGridProps {
  label: string;
  rows: MatrixRowItem[];
  columns: SelectOptionItem[];
  value: Record<string, string>;
  onChange: (val: Record<string, string>) => void;
  error?: string;
}

export const FormMatrixGrid: React.FC<FormMatrixGridProps> = ({
  label,
  rows,
  columns,
  value = {},
  onChange,
  error,
}) => {
  const { colors } = useTheme();

  const handleCellSelect = (rowId: string, colValue: string) => {
    onChange({ ...value, [rowId]: colValue });
  };

  return (
    <View style={styles.wrapper}>
      <ThemedText variant="caption" style={styles.label}>
        {label}
      </ThemedText>

      <View
        style={[
          styles.tableCard,
          {
            backgroundColor: colors.inputBg,
            borderColor: error ? colors.error : colors.border,
          },
        ]}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ minWidth: 460 }}>
            {/* Header Row */}
            <View style={[styles.headerRow, { backgroundColor: colors.surfaceAlt, borderBottomColor: colors.border }]}>
              <View style={styles.rowLabelCell}>
                <ThemedText variant="caption" style={{ fontWeight: '700' }}>
                  Amenity / Item
                </ThemedText>
              </View>
              {columns.map((col) => (
                <View key={col.value} style={styles.colCell}>
                  <ThemedText variant="caption" style={{ fontWeight: '700', textAlign: 'center' }}>
                    {col.label}
                  </ThemedText>
                </View>
              ))}
            </View>

            {/* Data Rows */}
            {rows.map((row, idx) => {
              const selectedCol = value[row.id];
              return (
                <View
                  key={row.id}
                  style={[
                    styles.dataRow,
                    idx < rows.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider },
                  ]}
                >
                  <View style={styles.rowLabelCell}>
                    <ThemedText style={{ fontSize: 13.5, fontWeight: '500' }}>{row.label}</ThemedText>
                  </View>

                  {columns.map((col) => {
                    const isSelected = selectedCol === col.value;
                    return (
                      <Pressable
                        key={col.value}
                        onPress={() => handleCellSelect(row.id, col.value)}
                        style={styles.colCell}
                      >
                        <View
                          style={[
                            styles.radioOuter,
                            { borderColor: isSelected ? colors.primary : colors.textSecondary },
                          ]}
                        >
                          {isSelected && (
                            <View style={[styles.radioInner, { backgroundColor: colors.primary }]} />
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {error && (
        <ThemedText variant="caption" style={{ color: colors.error, marginTop: 5 }}>
          {error}
        </ThemedText>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { marginBottom: 16 },
  label: { fontWeight: '600', marginBottom: 6 },
  tableCard: { borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  headerRow: { flexDirection: 'row', paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1 },
  dataRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 10 },
  rowLabelCell: { width: 175, paddingRight: 8 },
  colCell: { width: 105, alignItems: 'center', justifyContent: 'center' },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
});