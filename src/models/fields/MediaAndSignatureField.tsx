import React from 'react';
import { FormField } from './FormField';
import { BilingualMode, FieldRenderContext } from './types';
import { FormMediaUploader } from '../../components/FormMediaUploader';
import { FormBarcodeField } from '../../components/FormBarcodeField';
import { FormSignatureField, SignatureDataValue } from '../../components/FormSignatureField';
import { PickedMediaAsset } from '../../utils/mediaPicker';

export class MediaAndSignatureField extends FormField {
  public getDefaultValue(): any {
    if (this.type === 'barcode') return '';
    if (this.type === 'signature') return null;
    return [];
  }

  public validate(
    value: any,
    mode: BilingualMode,
    enforceRequired: boolean = this.required,
    allValues: Record<string, any> = {}
  ): string | null {
    if (this.type === 'barcode') {
      const baseErr = super.validate(value, mode, enforceRequired, allValues);
      if (baseErr) return baseErr;
      const code = String(value ?? '').trim();
      if (!code) return null;
      return this.validatePattern(code, mode);
    }

    if (this.type === 'signature') {
      const sig = value as SignatureDataValue | null;
      if (enforceRequired && !sig) {
        return `${this.getLocalizedText(this.label, mode)} is required.`;
      }
      if (sig && sig.mode === 'drawn' && sig.strokeCount < 6) {
        return 'Please draw a complete signature (or capture a thumb impression photo).';
      }
      return null;
    }

    // photo, video, audio, file
    const items: PickedMediaAsset[] = Array.isArray(value) ? value : [];
    const minCount = this.raw.minCount ?? (enforceRequired ? 1 : 0);
    const maxCount = this.raw.maxCount ?? 1;

    if (items.length < minCount) {
      return `Please upload or capture at least ${minCount} file${minCount === 1 ? '' : 's'} for ${this.getLocalizedText(
        this.label,
        mode
      )}.`;
    }
    if (items.length > maxCount) {
      return `Maximum ${maxCount} file${maxCount === 1 ? '' : 's'} allowed.`;
    }
    return null;
  }

  protected renderControl(ctx: FieldRenderContext): React.ReactNode {
    if (this.type === 'barcode') {
      return (
        <FormBarcodeField
          label={this.getDisplayLabel(ctx.bilingualMode)}
          formats={this.raw.formats}
          allowManualEntry={this.raw.allowManualEntry ?? true}
          maxLength={this.raw.maxLength ?? 50}
          value={ctx.value ?? ''}
          onChange={(val) => ctx.onChange(this.varName, val)}
          error={ctx.error}
        />
      );
    }

    if (this.type === 'signature') {
      return (
        <FormSignatureField
          label={this.getDisplayLabel(ctx.bilingualMode)}
          helpText={this.getHelpText(ctx.bilingualMode)}
          value={ctx.value ?? null}
          onChange={(val) => ctx.onChange(this.varName, val)}
          error={ctx.error}
        />
      );
    }

    const mediaType = this.type as 'photo' | 'video' | 'audio' | 'file';

    return (
      <FormMediaUploader
        label={this.getDisplayLabel(ctx.bilingualMode)}
        mediaType={mediaType}
        accept={this.raw.accept}
        maxCount={this.raw.maxCount ?? 1}
        maxSizeMB={this.raw.maxSizeMB ?? 10}
        maxDurationSec={this.raw.maxDurationSec}
        cameraOnly={false}
        requireGeoTag={false}
        value={Array.isArray(ctx.value) ? ctx.value : []}
        onChange={(files) => ctx.onChange(this.varName, files)}
        error={ctx.error}
      />
    );
  }
}