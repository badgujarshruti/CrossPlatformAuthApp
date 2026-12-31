import { RawFieldJSON, RawOptionItem, LocalizedText } from '../models/fields/types';

export interface NormalizedSection {
  id: string;
  title: LocalizedText;
  fields: RawFieldJSON[];
}

export interface NormalizedPage {
  id: string;
  title: LocalizedText;
  visibleIf?: any;
  sections: NormalizedSection[];
}

export interface NormalizedSurveySchema {
  id: string;
  title: LocalizedText;
  description: LocalizedText;
  accentColor: string;
  badgeColor: string;
  badgeTextColor: string;
  settings: {
    requireGpsOnSubmit: boolean;
    allowSaveDraft: boolean;
    showProgress: boolean;
  };
  dedup?: {
    keys: string[][];
    normalise: string[];
  };
  optionLists: Record<string, RawOptionItem[]>;
  pages: NormalizedPage[];
  fields: RawFieldJSON[];
}

const EN_TO_MR_FALLBACK: Record<string, string> = {
  'Household Survey (Demo)': 'घरगुती सर्वेक्षण (डेमो)',
  'Sample survey containing all 26 field types.': 'सर्व २६ प्रकारचे फील्ड असलेले नमुना सर्वेक्षण.',
  'Read to respondent: Your answers will only be used for this programme and kept confidential.':
    'उत्तरदात्याला वाचून दाखवा: तुमची उत्तरे केवळ या कार्यक्रमासाठी वापरली जातील आणि गोपनीय ठेवली जातील.',
  'Does the respondent agree to take part?': 'उत्तरदाता सहभागी होण्यास सहमत आहे का?',
  'Yes': 'होय',
  'No': 'नाही',
  'Cannot proceed without consent.': 'संमतीशिवाय सर्वेक्षण पुढे जाऊ शकत नाही.',
  'Date of visit': 'भेटीची तारीख',
  'Name of head of household': 'कुटुंबप्रमुखाचे नाव',
  'Full address': 'पूर्ण पत्ता',
  'Household photo': 'घराचा फोटो',
  'Short video of surroundings': 'परिसराचा छोटा व्हिडिओ',
  'Voice note (optional)': 'व्हॉइस नोट (ऐच्छिक)',
  'Respondent signature': 'उत्तरदात्याची स्वाक्षरी',
  'Photos, Recordings & Documents': 'फोटो, रेकॉर्डिंग आणि कागदपत्रे',
  'Source of drinking water': 'पिण्याच्या पाण्याचा स्रोत',
  'Government schemes received': 'मिळालेल्या सरकारी योजना',
  'Amenities in the area': 'परिसरातील सुविधा',
  'Electricity': 'वीज',
  'Piped water': 'नळाचे पाणी',
  'Paved road': 'पक्का रस्ता',
  'School within 2 km': '२ किमीच्या आत शाळा',
  'Available': 'उपलब्ध',
  'Partial': 'आंशिक',
  'Not available': 'उपलब्ध नाही',
  'None': 'काहीही नाही',
  'Well': 'विहीर',
  'Tanker': 'टँकर',
  'Other': 'इतर',
};

function translateToMarathiIfMissing(enText: string): string | undefined {
  if (!enText) return undefined;
  return EN_TO_MR_FALLBACK[enText.trim()];
}

function normalizeLoc(val: any, langObj?: any): LocalizedText {
  const source = langObj && typeof langObj === 'object' ? langObj : val;
  if (!source) return { en: '' };
  if (typeof source === 'string') {
    return {
      en: source,
      mr: translateToMarathiIfMissing(source),
    };
  }
  const en = source.en || (typeof val === 'string' ? val : '');
  const mr = source.mr || translateToMarathiIfMissing(en);
  return {
    en,
    mr,
    hin: source.hin || source.hi,
    hi: source.hi || source.hin,
  };
}

function attachOptionsFromLists(
  fields: any[],
  optionLists: Record<string, RawOptionItem[]>
): RawFieldJSON[] {
  return fields.map((f) => {
    let resolvedOptions =
      f.options && !Array.isArray(f.options) && typeof f.options === 'object'
        ? (f.options.en || []).map((optEn: string, idx: number) => ({
            value: optEn,
            label: {
              en: optEn,
              hin: f.options.hin?.[idx] || optEn,
              hi: f.options.hin?.[idx] || optEn,
              mr: f.options.mr?.[idx] || translateToMarathiIfMissing(optEn) || optEn,
            },
          }))
        : f.options || (f.optionsList && optionLists[f.optionsList]) || undefined;

    if (Array.isArray(resolvedOptions)) {
      resolvedOptions = resolvedOptions.map((opt: any) => {
        if (typeof opt === 'string') {
          return {
            value: opt,
            label: { en: opt, mr: translateToMarathiIfMissing(opt) },
          };
        }
        return {
          ...opt,
          label: normalizeLoc(opt.label),
        };
      });
    }

    const resolvedColumns = f.columns
      ? {
          ...f.columns,
          options: (
            f.columns.options ||
            (f.columns.optionsList && optionLists[f.columns.optionsList]) ||
            []
          ).map((o: any) => ({ ...o, label: normalizeLoc(o.label) })),
          rows: (f.columns.rows || []).map((r: any) => ({
            ...r,
            label: normalizeLoc(r.label),
          })),
        }
      : undefined;

    const resolvedSubFields = f.fields
      ? attachOptionsFromLists(f.fields, optionLists)
      : undefined;

    return {
      ...f,
      varName: f.varName || f.id,
      label: normalizeLoc(f.label, f.labelLang),
      placeholder: f.placeholder || f.placeholderLang ? normalizeLoc(f.placeholder, f.placeholderLang) : undefined,
      helpText: f.helpText ? normalizeLoc(f.helpText) : undefined,
      options: resolvedOptions,
      columns: resolvedColumns,
      fields: resolvedSubFields,
    };
  });
}

export function normalizeSurveyJson(
  rawInput: any,
  theme?: { accentColor?: string; badgeColor?: string; badgeTextColor?: string }
): NormalizedSurveySchema {
  // Unwrap API envelope `{ status: 200, data: { form: { ... } } }` if present
  const rawJson = rawInput?.data?.form || rawInput;

  const optionLists: Record<string, RawOptionItem[]> = rawJson.optionLists || {};
  const isV2MultiPage = Array.isArray(rawJson.pages);

  let pages: NormalizedPage[] = [];

  if (isV2MultiPage) {
    pages = rawJson.pages.map((p: any) => ({
      id: p.id,
      title: normalizeLoc(p.title),
      visibleIf: p.visibleIf,
      sections: (p.sections || []).map((s: any) => ({
        id: s.id,
        title: normalizeLoc(s.title),
        fields: attachOptionsFromLists(s.fields || [], optionLists),
      })),
    }));
  } else {
    const flatFields = attachOptionsFromLists(rawJson.fields || [], optionLists);
    pages = [
      {
        id: 'page_main',
        title: normalizeLoc(rawJson.title),
        sections: [
          {
            id: 'sec_main',
            title: normalizeLoc(rawJson.title),
            fields: flatFields,
          },
        ],
      },
    ];
  }

  const allFields: RawFieldJSON[] = pages.flatMap((p) =>
    p.sections.flatMap((s) => s.fields)
  );

  return {
    id: rawJson.surveyId || rawJson.formId || rawJson.id || `survey_${Date.now()}`,
    title: normalizeLoc(rawJson.title),
    description: normalizeLoc(rawJson.description),
    accentColor: theme?.accentColor || '#0D9488',
    badgeColor: theme?.badgeColor || '#CCFBF1',
    badgeTextColor: theme?.badgeTextColor || '#0F766E',
    settings: {
      requireGpsOnSubmit: Boolean(rawJson.settings?.requireGpsOnSubmit),
      allowSaveDraft: rawJson.settings?.allowSaveDraft !== false,
      showProgress: rawJson.settings?.showProgress !== false,
    },
    dedup: rawJson.dedup,
    optionLists,
    pages,
    fields: allFields,
  };
}