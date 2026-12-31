import React, { useState, useMemo, useEffect } from 'react';
import { View, Pressable, Modal, Platform, StyleSheet } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { ThemedText } from './ThemedText';
import { DateField } from '../models/fields/DateField';
import { BilingualMode } from '../models/fields/types';

interface FormDatePickerProps {
  field: DateField;
  value: string;
  onChange: (varName: string, newValue: string) => void;
  bilingualMode: BilingualMode;
  error?: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEK_DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export const FormDatePicker: React.FC<FormDatePickerProps> = ({
  field,
  value,
  onChange,
  bilingualMode,
  error,
}) => {
  const { colors, typography } = useTheme();
  const [open, setOpen] = useState(false);

  const displayLabel = field.getDisplayLabel(bilingualMode);

  const parsedDate = useMemo(() => field.parseDate(value), [field, value]);
  const [viewYear, setViewYear] = useState(parsedDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsedDate.getMonth());

  useEffect(() => {
    if (open) {
      setViewYear(parsedDate.getFullYear());
      setViewMonth(parsedDate.getMonth());
    }
  }, [open, parsedDate]);

  const calendarCells = useMemo(
    () => field.getCalendarCells(viewYear, viewMonth),
    [field, viewYear, viewMonth]
  );

  const selectBtnText =
    bilingualMode === 'mr'
      ? '📅 निवडा'
      : bilingualMode === 'hin'
      ? '📅 चुनें'
      : '📅 Select';

  const placeholderText = useMemo(() => {
    if (field.raw.placeholder) {
      return field.getLocalizedText(field.raw.placeholder, bilingualMode);
    }
    const cleanLabel = field.getLocalizedText(field.label, bilingualMode);
    if (bilingualMode === 'mr') return `${cleanLabel} निवडा`;
    if (bilingualMode === 'hin') return `${cleanLabel} चुनें`;
    return `Select ${cleanLabel}`;
  }, [field, bilingualMode]);

  const todayBtnText =
    bilingualMode === 'mr'
      ? 'आजची तारीख निवडा'
      : bilingualMode === 'hin'
      ? 'आज की तिथि चुनें'
      : 'Select Today';

  const closeBtnText =
    bilingualMode === 'mr'
      ? 'बंद करा'
      : bilingualMode === 'hin'
      ? 'बंद करें'
      : 'Close';

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const selectToday = () => {
    const todayYmd = field.formatYMD(
      new Date().getFullYear(),
      new Date().getMonth(),
      new Date().getDate()
    );
    onChange(field.varName, todayYmd);
    setOpen(false);
  };

  return (
    <View style={styles.container}>
      {Boolean(displayLabel) && (
        <ThemedText variant="caption" style={[styles.label, { color: colors.text }]}>
          {displayLabel}
        </ThemedText>
      )}

      <Pressable
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          Platform.OS === 'web' && ({ width: '100%', boxSizing: 'border-box' } as any),
          {
            backgroundColor: colors.inputBg,
            borderColor: error ? colors.error : open ? colors.primary : colors.border,
          },
        ]}
      >
        <ThemedText
          numberOfLines={1}
          style={{
            color: value ? colors.text : colors.textSecondary,
            fontFamily: typography.bodyFont,
            fontSize: 14.5 * typography.scale,
            flex: 1,
          }}
        >
          {value ? `${field.formatPretty(value)}  (${value})` : placeholderText}
        </ThemedText>
        <ThemedText style={{ color: colors.primary, fontSize: 13, fontWeight: '700', marginLeft: 8 }}>
          {selectBtnText}
        </ThemedText>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <View style={styles.header}>
              <ThemedText variant="subheading" style={{ fontSize: 15, flex: 1 }}>
                {displayLabel}
              </ThemedText>
              <Pressable onPress={() => setOpen(false)} style={{ padding: 4 }}>
                <ThemedText style={{ color: colors.textSecondary, fontWeight: '700' }}>✕</ThemedText>
              </Pressable>
            </View>

            <View style={[styles.monthNav, { backgroundColor: colors.surfaceAlt }]}>
              <Pressable onPress={prevMonth} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <ThemedText style={{ fontWeight: '700', color: colors.primary }}>◀</ThemedText>
              </Pressable>
              <ThemedText style={{ fontWeight: '700', fontSize: 15 }}>
                {MONTH_NAMES[viewMonth]} {viewYear}
              </ThemedText>
              <Pressable onPress={nextMonth} style={{ paddingHorizontal: 10, paddingVertical: 4 }}>
                <ThemedText style={{ fontWeight: '700', color: colors.primary }}>▶</ThemedText>
              </Pressable>
            </View>

            <View style={{ flexDirection: 'row', marginBottom: 6 }}>
              {WEEK_DAYS.map((wd) => (
                <View key={wd} style={{ flex: 1, alignItems: 'center' }}>
                  <ThemedText variant="caption" style={{ fontWeight: '700', fontSize: 11 }}>
                    {wd}
                  </ThemedText>
                </View>
              ))}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {calendarCells.map((day, index) => {
                if (day === null) {
                  return <View key={`empty-${index}`} style={{ width: '14.28%', height: 38 }} />;
                }
                const cellYMD = field.formatYMD(viewYear, viewMonth, day);
                const isSelected = value === cellYMD;
                return (
                  <Pressable
                    key={cellYMD}
                    onPress={() => {
                      onChange(field.varName, cellYMD);
                      setOpen(false);
                    }}
                    style={[
                      styles.dayCell,
                      isSelected && { backgroundColor: colors.primary },
                    ]}
                  >
                    <ThemedText
                      style={{
                        color: isSelected ? '#FFFFFF' : colors.text,
                        fontWeight: isSelected ? '700' : '400',
                        fontSize: 13.5,
                      }}
                    >
                      {day}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.footer, { borderTopColor: colors.divider }]}>
              <Pressable onPress={selectToday} style={{ paddingVertical: 6, paddingHorizontal: 10 }}>
                <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
                  {todayBtnText}
                </ThemedText>
              </Pressable>
              <Pressable onPress={() => setOpen(false)} style={{ paddingVertical: 6, paddingHorizontal: 10 }}>
                <ThemedText variant="caption" style={{ color: colors.textSecondary, fontWeight: '600' }}>
                  {closeBtnText}
                </ThemedText>
              </Pressable>
            </View>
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
    maxWidth: 380,
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    elevation: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  monthNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 12,
  },
  dayCell: {
    width: '14.28%',
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
  },
});