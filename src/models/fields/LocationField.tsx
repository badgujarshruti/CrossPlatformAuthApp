import React from 'react';
import { Platform } from 'react-native';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext } from './types';
import {
  FormGpsField,
  GeoPointValue,
  calculateDistanceMeters,
} from '../../components/FormGpsField';

export class LocationField extends FormField {
  public getDefaultValue(): GeoPointValue | null {
    return null;
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    allValues: Record<string, any> = {}
  ): string | null {
    const baseErr = super.validate(value, mode, enforceRequired, allValues);
    if (baseErr) return baseErr;

    const pt = value as GeoPointValue | null;
    if (!pt) return null;

    if (this.type === 'gps' && typeof this.raw.minAccuracyM === 'number') {
      const effectiveLimit =
        Platform.OS === 'web'
          ? Math.max(this.raw.minAccuracyM, 150)
          : Math.max(this.raw.minAccuracyM, 100);

      if (pt.accuracyMeters > effectiveLimit) {
        if (mode === 'mr') {
          return `GPS अचूकता (±${pt.accuracyMeters}m) आवश्यक मर्यादेपेक्षा (${effectiveLimit}m) जास्त आहे.`;
        }
        if (mode === 'hin') {
          return `GPS सटीकता (±${pt.accuracyMeters}m) निर्धारित सीमा (${effectiveLimit}m) से अधिक है।`;
        }
        return `GPS accuracy (±${pt.accuracyMeters}m) exceeds the ${effectiveLimit}m threshold.`;
      }
    }

    if (this.raw.maxDistanceFromField && allValues) {
      const refPt = allValues[this.raw.maxDistanceFromField.field] as GeoPointValue | null;
      const maxMeters = this.raw.maxDistanceFromField.meters;
      if (refPt && typeof refPt.latitude === 'number') {
        const dist = calculateDistanceMeters(
          refPt.latitude,
          refPt.longitude,
          pt.latitude,
          pt.longitude
        );
        if (dist > maxMeters) {
          if (mode === 'mr') {
            return `निवडलेले ठिकाण ${dist}m अंतरावर आहे (ते ${maxMeters}m च्या आत असणे आवश्यक आहे).`;
          }
          if (mode === 'hin') {
            return `चुना गया स्थान ${dist}m दूर है (यह ${maxMeters}m के भीतर होना चाहिए)।`;
          }
          return `Selected point is ${dist}m away (must be within ${maxMeters}m of ${this.raw.maxDistanceFromField.field}).`;
        }
      }
    }

    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    const refFieldKey = this.raw.maxDistanceFromField?.field;
    const refPoint = refFieldKey && ctx.allValues ? ctx.allValues[refFieldKey] : null;

    return (
      <FormGpsField
        label={this.getDisplayLabel(ctx.bilingualMode)}
        helpText={this.getHelpText(ctx.bilingualMode)}
        isMapPin={this.type === 'mappin'}
        minAccuracyM={this.raw.minAccuracyM ?? 50}
        allowManualEntry={Boolean(this.raw.allowManualEntry)}
        referencePoint={refPoint}
        maxDistanceMeters={this.raw.maxDistanceFromField?.meters}
        value={ctx.value ?? null}
        onChange={(val) => ctx.onChange(this.varName, val)}
        error={ctx.error}
      />
    );
  }
}