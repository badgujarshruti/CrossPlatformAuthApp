import { RawFieldJSON } from './types';
import { FormField } from './FormField';
import { TextField } from './TextField';
import { NumberField } from './NumberField';
import { SelectField } from './SelectField';
import { DateField } from './DateField';
import { CheckboxGroupField } from './CheckboxGroupField';
import { NoteAndCalculatedField } from './NoteAndCalculatedField';
import { MatrixField } from './MatrixField';
import { RepeatGroupField } from './RepeatGroupField';
import { LocationField } from './LocationField';
import { MediaAndSignatureField } from './MediaAndSignatureField';

export class FormFieldFactory {
  public static create(raw: RawFieldJSON): FormField {
    switch (raw.type) {
      case 'text':
      case 'longtext':
      case 'textarea':
      case 'email':
      case 'phone':
        return new TextField(raw);

      case 'number':
      case 'decimal':
        return new NumberField(raw);

      case 'select':
      case 'dropdown':
      case 'cascade':
      case 'radio':
        return new SelectField(raw);

      case 'date':
      case 'time':
      case 'datetime':
        return new DateField(raw);

      case 'checkbox_group':
      case 'checkboxes':
      case 'multiselect':
        return new CheckboxGroupField(raw);

      case 'note':
      case 'calculated':
        return new NoteAndCalculatedField(raw);

      case 'matrix':
        return new MatrixField(raw);

      case 'repeat':
        return new RepeatGroupField(raw);

      case 'gps':
      case 'mappin':
        return new LocationField(raw);

      case 'photo':
      case 'video':
      case 'audio':
      case 'file':
      case 'barcode':
      case 'qr':
      case 'signature':
        return new MediaAndSignatureField(raw);

      default:
        return new TextField(raw);
    }
  }

  public static createAll(rawFields: RawFieldJSON[]): FormField[] {
    return rawFields.map((raw) => FormFieldFactory.create(raw));
  }
}