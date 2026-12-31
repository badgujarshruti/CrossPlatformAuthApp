import React from 'react';
import { View, StyleSheet } from 'react-native';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext } from './types';
import { FormDatePicker } from '../../components/FormDatePicker';
import { FormTimePicker } from '../../components/FormTimePicker';
import { ThemedText } from '../../components/ThemedText';
import { resolveRelativeDate } from '../../utils/jsonLogicEngine';

export class DateField extends FormField {
  public getDefaultValue(): string {
    if (this.type === 'date') {
      return resolveRelativeDate(this.raw.default) || '';
    }
    return typeof this.raw.default === 'string' ? this.raw.default : '';
  }

  public parseDate(ymd: string): Date {
    if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return new Date();
    const [y, m, d] = ymd.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  public formatYMD(year: number, monthZeroBased: number, day: number): string {
    const mm = String(monthZeroBased + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    return `${year}-${mm}-${dd}`;
  }

  public formatPretty(ymd: string): string {
    const dateObj = this.parseDate(ymd);
    return dateObj.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }

  public getCalendarCells(year: number, monthZeroBased: number): (number | null)[] {
    const firstWeekday = new Date(year, monthZeroBased, 1).getDay();
    const daysInMonth = new Date(year, monthZeroBased + 1, 0).getDate();
    const cells: (number | null)[] = Array(firstWeekday).fill(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(d);
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    allValues: Record<string, any> = {}
  ): string | null {
    const baseErr = super.validate(value, mode, enforceRequired, allValues);
    if (baseErr) return baseErr;

    const val = String(value ?? '').trim();
    if (!val) return null;

    const lbl = this.getLocalizedText(this.label, mode);

    if (this.type === 'date') {
      const minDate = resolveRelativeDate(this.raw.min);
      const maxDate = resolveRelativeDate(this.raw.max);
      if (minDate && val < minDate) {
        if (mode === 'mr') return `${lbl} ही तारीख ${minDate} च्या आधीची असू शकत नाही.`;
        if (mode === 'hin') return `${lbl} की तिथि ${minDate} से पहले नहीं हो सकती।`;
        return `${lbl} cannot be earlier than ${minDate}.`;
      }
      if (maxDate && val > maxDate) {
        if (mode === 'mr') return `${lbl} ही तारीख ${maxDate} च्या नंतरची असू शकत नाही.`;
        if (mode === 'hin') return `${lbl} की तिथि ${maxDate} के बाद नहीं हो सकती।`;
        return `${lbl} cannot be later than ${maxDate}.`;
      }
    }

    if (this.type === 'time') {
      const minTime = typeof this.raw.min === 'string' ? this.raw.min : undefined;
      const maxTime = typeof this.raw.max === 'string' ? this.raw.max : undefined;
      if (minTime && val < minTime) {
        if (mode === 'mr') return `${lbl} ही वेळ ${minTime} किंवा त्यानंतरची असावी.`;
        if (mode === 'hin') return `${lbl} का समय ${minTime} या उसके बाद का होना चाहिए।`;
        return `${lbl} must be at or after ${minTime}.`;
      }
      if (maxTime && val > maxTime) {
        if (mode === 'mr') return `${lbl} ही वेळ ${maxTime} किंवा त्याआधीची असावी.`;
        if (mode === 'hin') return `${lbl} का समय ${maxTime} या उससे पहले का होना चाहिए।`;
        return `${lbl} must be at or before ${maxTime}.`;
      }
    }

    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    if (this.type === 'time') {
      return (
        <View style={styles.fieldWrapper}>
          <FormTimePicker
            label={this.getDisplayLabel(ctx.bilingualMode)}
            value={ctx.value ?? ''}
            onChange={(val) => ctx.onChange(this.varName, val)}
            minTime={typeof this.raw.min === 'string' ? this.raw.min : undefined}
            maxTime={typeof this.raw.max === 'string' ? this.raw.max : undefined}
            error={ctx.error}
          />
        </View>
      );
    }

    if (this.type === 'datetime') {
      const rawVal = String(ctx.value ?? '');
      const [datePart = '', timeWithSec = ''] = rawVal.split('T');
      const timePart = timeWithSec.slice(0, 5);

      const updateDateTime = (newDate: string, newTime: string) => {
        if (!newDate && !newTime) {
          ctx.onChange(this.varName, '');
          return;
        }
        const d = newDate || new Date().toISOString().slice(0, 10);
        const t = newTime || '09:00';
        ctx.onChange(this.varName, `${d}T${t}:00`);
      };

      const baseLabel = this.getLocalizedText(this.label, ctx.bilingualMode);
      const timeSuffix =
        ctx.bilingualMode === 'mr'
          ? 'वेळ (Time)'
          : ctx.bilingualMode === 'hin'
          ? 'समय (Time)'
          : 'Time';

      return (
        <View style={styles.datetimeGroup}>
          <View style={styles.subFieldBlock}>
            <FormDatePicker
              field={this}
              bilingualMode={ctx.bilingualMode}
              value={datePart}
              onChange={(_k, d) => updateDateTime(d, timePart)}
            />
          </View>

          <View style={styles.subFieldBlock}>
            <FormTimePicker
              label={`${baseLabel} — ${timeSuffix}`}
              value={timePart}
              onChange={(t) => updateDateTime(datePart, t)}
              error={ctx.error}
            />
          </View>
        </View>
      );
    }

    return (
      <View style={styles.fieldWrapper}>
        <FormDatePicker
          field={this}
          bilingualMode={ctx.bilingualMode}
          value={ctx.value ?? ''}
          onChange={ctx.onChange}
          error={ctx.error}
        />
        {ctx.error && (
          <ThemedText variant="caption" style={[styles.feedbackText, { color: ctx.colors.error }]}>
            {ctx.error}
          </ThemedText>
        )}
      </View>
    );
  }
}

const styles = StyleSheet.create({
  fieldWrapper: {
    width: '100%',
  },
  datetimeGroup: {
    width: '100%',
    gap: 18,
  },
  subFieldBlock: {
    width: '100%',
  },
  feedbackText: {
    marginTop: 6,
    lineHeight: 18,
  },
});