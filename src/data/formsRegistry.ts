import zeroWasteRaw from './zeroWasteForm.json';
import householdSurveyRaw from './householdSurvey.json';
import { normalizeSurveyJson, NormalizedSurveySchema } from './surveySchemaAdapter';

export type FormSchemaDefinition = NormalizedSurveySchema;

export const AVAILABLE_FORMS: FormSchemaDefinition[] = [
  normalizeSurveyJson(zeroWasteRaw, {
    accentColor: '#0D9488',
    badgeColor: '#CCFBF1',
    badgeTextColor: '#0F766E',
  }),
  normalizeSurveyJson(householdSurveyRaw, {
    accentColor: '#2563EB',
    badgeColor: '#DBEAFE',
    badgeTextColor: '#1D4ED8',
  }),
];