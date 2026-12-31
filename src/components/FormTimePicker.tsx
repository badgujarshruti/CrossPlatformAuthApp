import React, { useState } from 'react';
import { View, Pressable, Modal, ScrollView, Platform, StyleSheet } from 'react-native';
import { ThemedText } from './ThemedText';
import { useTheme } from '../context/ThemeContext';

interface FormTimePickerProps {
  label: string;
  value: string; // "HH:mm"
  onChange: (val: string) => void;
  minTime?: string;
  maxTime?: string;
  error?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

export const FormTimePicker: React.FC<FormTimePickerProps> = ({
  label,
  value,
  onChange,
  minTime,
  maxTime,
  error,
}) => {
  const { colors, typography, bilingualMode } = useTheme();
  const [open, setOpen] = useState(false);

  const [selectedHour, selectedMinute] = value ? value.split(':') : ['09', '00'];

  const placeholderText =
    bilingualMode === 'mr'
      ? 'वेळ निवडा (HH:mm)...'
      : bilingualMode === 'hin'
      ? 'समय चुनें (HH:mm)...'
      : 'Select time (HH:mm)...';

  const allowedWindowLabel =
    bilingualMode === 'mr'
      ? 'अनुमत वेळ'
      : bilingualMode === 'hin'
      ? 'अनुमत समय'
      : 'Allowed window';

  const confirmBtnLabel =
    bilingualMode === 'mr'
      ? 'वेळ निश्चित करा'
      : bilingualMode === 'hin'
      ? 'समय की पुष्टि करें'
      : 'Confirm Time';

  if (Platform.OS === 'web') {
    return (
      <View style={styles.wrapper}>
        {Boolean(label) && (
          <ThemedText variant="caption" style={[styles.label, { color: colors.text }]}>
            {label}
          </ThemedText>
        )}
        <input
          type="time"
          value={value || ''}
          min={minTime}
          max={maxTime}
          onChange={(e: any) => onChange(e.target.value)}
          style={{
            padding: '11px 12px',
            minHeight: 44,
            borderRadius: 8,
            border: `1px solid ${error ? colors.error : colors.border}`,
            backgroundColor: colors.inputBg,
            color: colors.text,
            fontFamily: typography.bodyFont,
            fontSize: 14.5 * typography.scale,
            width: '100%',
            boxSizing: 'border-box',
          }}
        />
        {error && (
          <ThemedText variant="caption" style={{ color: colors.error, marginTop: 6 }}>
            {error}
          </ThemedText>
        )}
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      {Boolean(label) && (
        <ThemedText variant="caption" style={[styles.label, { color: colors.text }]}>
          {label}
        </ThemedText>
      )}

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
        <ThemedText style={{ color: value ? colors.text : colors.textSecondary, flex: 1 }}>
          {value || placeholderText}
        </ThemedText>
        <ThemedText variant="caption" style={{ color: colors.textSecondary }}>
          🕒
        </ThemedText>
      </Pressable>

      {error && (
        <ThemedText variant="caption" style={{ color: colors.error, marginTop: 6 }}>
          {error}
        </ThemedText>
      )}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable
            style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <ThemedText variant="subheading" style={{ marginBottom: 10 }}>
              {label}
            </ThemedText>
            {(minTime || maxTime) && (
              <ThemedText variant="caption" style={{ marginBottom: 10 }}>
                {allowedWindowLabel}: {minTime || '00:00'} – {maxTime || '23:59'}
              </ThemedText>
            )}

            <View style={{ flexDirection: 'row', gap: 12, height: 210 }}>
              <ScrollView style={{ flex: 1 }}>
                {HOURS.map((h) => (
                  <Pressable
                    key={h}
                    onPress={() => onChange(`${h}:${selectedMinute || '00'}`)}
                    style={[
                      styles.pickerCell,
                      { backgroundColor: h === selectedHour ? colors.primarySoft : 'transparent' },
                    ]}
                  >
                    <ThemedText style={{ fontWeight: h === selectedHour ? '700' : '400' }}>
                      {h} hr
                    </ThemedText>
                  </Pressable>
                ))}
              </ScrollView>

              <ScrollView style={{ flex: 1 }}>
                {MINUTES.map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => onChange(`${selectedHour || '09'}:${m}`)}
                    style={[
                      styles.pickerCell,
                      { backgroundColor: m === selectedMinute ? colors.primarySoft : 'transparent' },
                    ]}
                  >
                    <ThemedText style={{ fontWeight: m === selectedMinute ? '700' : '400' }}>
                      {m} min
                    </ThemedText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>

            <Pressable
              onPress={() => {
                if (!value) onChange('09:00');
                setOpen(false);
              }}
              style={[styles.doneBtn, { backgroundColor: colors.primary }]}
            >
              <ThemedText style={{ color: '#FFF', fontWeight: '700' }}>{confirmBtnLabel}</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { width: '100%', marginBottom: 4 },
  label: { fontWeight: '600', marginBottom: 6, lineHeight: 19 },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    minHeight: 44,
    borderRadius: 8,
    borderWidth: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: { width: '100%', maxWidth: 380, borderRadius: 14, borderWidth: 1, padding: 18 },
  pickerCell: { paddingVertical: 9, paddingHorizontal: 12, borderRadius: 6, alignItems: 'center' },
  doneBtn: { marginTop: 12, paddingVertical: 11, borderRadius: 8, alignItems: 'center' },
});