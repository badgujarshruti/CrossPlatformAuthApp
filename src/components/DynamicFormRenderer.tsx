import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { View, Pressable, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ThemedText } from './ThemedText';
import { FormFieldFactory, FormField, NoteAndCalculatedField } from '../models/fields';
import { dbService } from '../database/db';
import { evaluateJsonLogic } from '../utils/jsonLogicEngine';
import type { FormSchemaDefinition } from '../data/formsRegistry';

interface DynamicFormRendererProps {
  formSchema: FormSchemaDefinition;
  initialValues?: Record<string, any>;
  onBack?: () => void;
  onSavedToDb?: () => void;
}

const RENDERER_COPY = {
  backToForms: {
    en: '← Back to Form Selection',
    mr: '← फॉर्म निवडीकडे परत जा',
    hin: '← फ़ॉर्म चयन पर वापस जाएँ',
  },
  operatorLabel: {
    en: 'Operator',
    mr: 'सर्वेक्षक / ऑपरेटर',
    hin: 'ऑपरेटर',
  },
  stepLabel: {
    en: 'Step',
    mr: 'टप्पा',
    hin: 'चरण',
  },
  ofLabel: {
    en: 'of',
    mr: 'पैकी',
    hin: 'में से',
  },
  previousBtn: {
    en: '← Previous',
    mr: '← मागील',
    hin: '← पिछला',
  },
  saveDraftBtn: {
    en: 'Save Draft',
    mr: 'ड्राफ्ट जतन करा',
    hin: 'ड्राफ़्ट सहेजें',
  },
  nextStepBtn: {
    en: 'Next Step →',
    mr: 'पुढील टप्पा →',
    hin: 'अगला चरण →',
  },
  submittingBtn: {
    en: 'Submitting...',
    mr: 'सबमिट होत आहे...',
    hin: 'सबमिट हो रहा है...',
  },
  submitPrefix: {
    en: 'Submit',
    mr: 'सबमिट करा:',
    hin: 'सबमिट करें:',
  },
  fillAnotherBtn: {
    en: '+ Fill Another Entry',
    mr: '+ नवीन नोंद भरा',
    hin: '+ एक और प्रविष्टि भरें',
  },
  draftSavedMsg: {
    en: 'Draft saved successfully!',
    mr: 'ड्राफ्ट यशस्वीरित्या जतन केले गेले!',
    hin: 'ड्राफ़्ट सफलतापूर्वक सहेजा गया!',
  },
  draftLocalMsg: {
    en: 'Draft saved offline.',
    mr: 'ड्राफ्ट ऑफलाइन जतन केले गेले.',
    hin: 'ड्राफ़्ट ऑफ़लाइन सहेजा गया।',
  },
  submittedMsg: {
    en: 'Form Submitted Successfully!',
    mr: 'फॉर्म यशस्वीरित्या सबमिट झाला!',
    hin: 'फ़ॉर्म सफलतापूर्वक सबमिट हो गया!',
  },
  recordedUnder: {
    en: 'Recorded under',
    mr: 'नोंदणीकृत वापरकर्ता:',
    hin: 'दर्ज किया गया:',
  },
  gpsRequiredMsg: {
    en: 'GPS coordinates are required before submitting this survey.',
    mr: 'हे सर्वेक्षण सबमिट करण्यापूर्वी जीपीएस (GPS) निर्देशांक आवश्यक आहेत.',
    hin: 'इस सर्वेक्षण को सबमिट करने से पहले जीपीएस (GPS) निर्देशांक आवश्यक हैं।',
  },
};

export const DynamicFormRenderer: React.FC<DynamicFormRendererProps> = ({
  formSchema,
  initialValues,
  onBack,
  onSavedToDb,
}) => {
  const { colors, typography, bilingualMode } = useTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isMobile = width < 600;

  const t = useCallback(
    (entry: { en: string; mr: string; hin: string }) => {
      if (bilingualMode === 'mr') return entry.mr;
      if (bilingualMode === 'hin') return entry.hin;
      if (bilingualMode === 'en+mr') return `${entry.en} / ${entry.mr}`;
      if (bilingualMode === 'en+hin') return `${entry.en} / ${entry.hin}`;
      return entry.en;
    },
    [bilingualMode]
  );

  // Map every field id -> FormField instance
  const fieldMap = useMemo(() => {
    const map: Record<string, FormField> = {};
    formSchema.fields.forEach((raw) => {
      const inst = FormFieldFactory.create(raw);
      map[inst.varName] = inst;
    });
    return map;
  }, [formSchema]);

  const allFieldInstances = useMemo(() => Object.values(fieldMap), [fieldMap]);

  const buildInitialValues = useCallback(
    (fields: FormField[]) => {
      const initial: Record<string, any> = {};
      fields.forEach((field) => {
        initial[field.varName] = field.getDefaultValue();
      });
      return {
        ...initial,
        ...(initialValues || {}),
      };
    },
    [initialValues]
  );

  const [formValues, setFormValues] = useState<Record<string, any>>(() =>
    buildInitialValues(allFieldInstances)
  );
  const [sessionUid, setSessionUid] = useState<string>(
    () => `${user?.email || 'anon'}_${formSchema.id}_${Date.now()}`
  );
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [warnings, setWarnings] = useState<Record<string, string>>({});
  const [validationBanner, setValidationBanner] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Reset or load resumed draft state when switching forms
  useEffect(() => {
    setFormValues(buildInitialValues(allFieldInstances));
    setSessionUid(`${user?.email || 'anon'}_${formSchema.id}_${Date.now()}`);
    setCurrentPageIndex(0);
    setErrors({});
    setWarnings({});
    setValidationBanner(null);
    setStatusMessage(null);
    setIsSubmitted(false);
  }, [allFieldInstances, formSchema.id, user?.email, buildInitialValues]);

  // Compute live values including `calculated` fields so JsonLogic rules can reference them
  const computedValues = useMemo(() => {
    const merged = { ...formValues };
    allFieldInstances.forEach((f) => {
      if (f instanceof NoteAndCalculatedField && f.type === 'calculated') {
        merged[f.varName] = f.computeValue(merged);
      }
    });
    return merged;
  }, [formValues, allFieldInstances]);

  /** Builds a clean step-by-step payload and step-labeled media index */
  const buildStructuredPayload = useCallback(
    (status: 'LIVE_DRAFT' | 'DRAFT' | 'SUBMITTED') => {
      const steps: Record<string, any> = {};
      const stepMedia: Array<{
        stepNumber: number;
        stepId: string;
        stepTitle: string;
        fieldId: string;
        fieldLabel: string;
        mediaTag: string;
        item: any;
      }> = [];

      let photoCounter = 0;
      let videoCounter = 0;
      let audioCounter = 0;
      let docCounter = 0;

      formSchema.pages.forEach((page, idx) => {
        const stepNumber = idx + 1;
        const stepKey = `step_${stepNumber}_${page.id}`;
        const stepFields: Record<string, any> = {};

        page.sections.forEach((sec) => {
          sec.fields.forEach((raw) => {
            const varName = raw.varName || raw.id || '';
            const val = computedValues[varName];
            if (raw.type === 'note') return;

            stepFields[varName] = val;

            // Tag media items with their exact step & sequence (e.g., Photo 1 - Step 6)
            if (['photo', 'video', 'audio', 'file', 'signature'].includes(raw.type) && val) {
              const items = Array.isArray(val) ? val : [val];
              items.forEach((mediaItem) => {
                if (!mediaItem) return;
                let mediaTag = `Media_Step_${stepNumber}`;
                if (raw.type === 'photo') {
                  photoCounter += 1;
                  mediaTag = `Photo_${photoCounter}_Step_${stepNumber}`;
                } else if (raw.type === 'video') {
                  videoCounter += 1;
                  mediaTag = `Video_${videoCounter}_Step_${stepNumber}`;
                } else if (raw.type === 'audio') {
                  audioCounter += 1;
                  mediaTag = `Audio_${audioCounter}_Step_${stepNumber}`;
                } else if (raw.type === 'file') {
                  docCounter += 1;
                  mediaTag = `Document_${docCounter}_Step_${stepNumber}`;
                } else if (raw.type === 'signature') {
                  mediaTag = `Signature_Step_${stepNumber}`;
                }

                stepMedia.push({
                  stepNumber,
                  stepId: page.id,
                  stepTitle: page.title.en,
                  fieldId: varName,
                  fieldLabel: typeof raw.label === 'string' ? raw.label : raw.label?.en || varName,
                  mediaTag,
                  item: mediaItem,
                });
              });
            }
          });
        });

        steps[stepKey] = {
          stepNumber,
          title: page.title.en,
          values: stepFields,
        };
      });

      return JSON.stringify({
        status,
        submittedBy: user ? { id: user.id, name: user.name, email: user.email } : null,
        steps,
        stepMedia,
        fields: computedValues,
      });
    },
    [formSchema.pages, computedValues, user]
  );

  const buildDynamicSummary = useCallback((): string => {
    const parts: string[] = [];
    for (const field of allFieldInstances) {
      const val = computedValues[field.varName];
      if (typeof val === 'string' && val.trim() && field.type !== 'note') {
        parts.push(`${field.getLocalizedText(field.label, 'en')}: ${val.trim()}`);
      }
      if (parts.length >= 3) break;
    }
    return parts.join(' • ') || `${formSchema.title.en} entry`;
  }, [allFieldInstances, computedValues, formSchema.title.en]);

  // Subscribe to real-time updates silently
  useEffect(() => {
    if (!user?.email) return;
    return dbService.subscribeToRealtimeUpdates(user.email, () => {
      onSavedToDb?.();
    });
  }, [user?.email, onSavedToDb]);

  // Silent debounced auto-save (1.5s after any field change)
  useEffect(() => {
    if (!user?.email || isSubmitted || isSaving) return;
    const hasAnyInput = Object.values(formValues).some(
      (v) => v !== '' && v !== null && (!Array.isArray(v) || v.length > 0)
    );
    if (!hasAnyInput) return;

    const timer = setTimeout(async () => {
      const ok = await dbService.pushRealtimeRecord({
        clientUid: sessionUid,
        formId: formSchema.id,
        formTitle: `${formSchema.title.en} (Live)`,
        userId: user.email,
        userName: user.name,
        languageMode: bilingualMode,
        summaryText: `[LIVE] ${buildDynamicSummary()}`,
        payloadJson: buildStructuredPayload('LIVE_DRAFT'),
        submittedAt: new Date().toISOString(),
      });
      if (ok) onSavedToDb?.();
    }, 1500);

    return () => clearTimeout(timer);
  }, [
    formValues,
    sessionUid,
    user,
    formSchema,
    bilingualMode,
    buildDynamicSummary,
    buildStructuredPayload,
    onSavedToDb,
    isSubmitted,
    isSaving,
  ]);

  // Filter pages whose `visibleIf` condition evaluates to true
  const visiblePages = useMemo(() => {
    return formSchema.pages.filter((page) => {
      if (!page.visibleIf) return true;
      return Boolean(evaluateJsonLogic(page.visibleIf, computedValues));
    });
  }, [formSchema.pages, computedValues]);

  const safePageIndex = Math.min(currentPageIndex, Math.max(0, visiblePages.length - 1));
  const activePage = visiblePages[safePageIndex] || visiblePages[0];
  const isMultiPage = visiblePages.length > 1;
  const isLastPage = safePageIndex === visiblePages.length - 1;

  const handleFieldChange = (varName: string, newValue: any) => {
    setFormValues((prev) => {
      const next = { ...prev, [varName]: newValue };
      // Clear any downstream `cascade` dropdowns whose parentField changed
      allFieldInstances.forEach((f) => {
        if (f.raw.parentField === varName) {
          next[f.varName] = '';
        }
      });
      return next;
    });

    if (errors[varName]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[varName];
        return copy;
      });
    }
    if (validationBanner) setValidationBanner(null);
    if (statusMessage) setStatusMessage(null);
    if (isSubmitted) setIsSubmitted(false);
  };

  const getLocText = (loc: any) => {
    if (!loc) return '';
    if (typeof loc === 'string') return loc;
    const hindi = loc.hin || loc.hi || loc.en;
    const marathi = loc.mr || loc.hin || loc.hi || loc.en;
    if (bilingualMode === 'en+mr') return loc.mr || loc.hin || loc.hi ? `${loc.en}\n${marathi}` : loc.en;
    if (bilingualMode === 'en+hin') return loc.hin || loc.hi ? `${loc.en}\n${hindi}` : loc.en;
    if (bilingualMode === 'mr') return marathi;
    if (bilingualMode === 'hin') return hindi;
    return loc.en;
  };

  /** Validates a subset of fields (either active page or entire survey) */
  const runValidation = (targetFields: FormField[]): boolean => {
    const newErrors: Record<string, string> = {};
    const newWarnings: Record<string, string> = {};

    targetFields.forEach((field) => {
      const res = field.validateFull(computedValues[field.varName], computedValues, bilingualMode);
      if (res.blockErrors.length > 0) {
        newErrors[field.varName] = res.blockErrors[0];
      }
      if (res.warnings.length > 0) {
        newWarnings[field.varName] = res.warnings[0];
      }
    });

    setErrors(newErrors);
    setWarnings(newWarnings);

    const blockCount = Object.keys(newErrors).length;
    if (blockCount > 0) {
      if (bilingualMode === 'mr') {
        setValidationBanner(`पुढे जाण्यापूर्वी कृपया ${blockCount} आवश्यक किंवा अवैध फील्ड दुरुस्त करा.`);
      } else if (bilingualMode === 'hin') {
        setValidationBanner(`आगे बढ़ने से पहले कृपया ${blockCount} आवश्यक या अमान्य फ़ील्ड ठीक करें।`);
      } else {
        setValidationBanner(
          `Please resolve ${blockCount} required or invalid field${blockCount === 1 ? '' : 's'} before continuing.`
        );
      }
      return false;
    }

    setValidationBanner(null);
    return true;
  };

  const handleNextPage = () => {
    if (!activePage) return;
    const pageFieldInstances = activePage.sections
      .flatMap((s) => s.fields)
      .map((raw) => fieldMap[raw.varName || raw.id || ''])
      .filter(Boolean);

    if (!runValidation(pageFieldInstances)) return;
    setCurrentPageIndex((prev) => Math.min(prev + 1, visiblePages.length - 1));
  };

  const handleSaveDraft = async () => {
    if (!user?.email) {
      setValidationBanner('Authentication required. Please sign in to save a draft.');
      return;
    }
    setIsSaving(true);
    try {
      const submittedAt = new Date().toISOString();
      const summary = `[DRAFT] ${buildDynamicSummary()}`;
      const payloadJson = buildStructuredPayload('DRAFT');

      await dbService.insertSubmission({
        clientUid: sessionUid,
        formId: formSchema.id,
        formTitle: `${formSchema.title.en} (Draft)`,
        userId: user.email,
        userName: user.name,
        languageMode: bilingualMode,
        summaryText: summary,
        payloadJson,
        submittedAt,
      });

      const ok = await dbService.pushRealtimeRecord({
        clientUid: sessionUid,
        formId: formSchema.id,
        formTitle: `${formSchema.title.en} (Draft)`,
        userId: user.email,
        userName: user.name,
        languageMode: bilingualMode,
        summaryText: summary,
        payloadJson,
        submittedAt,
      });

      setStatusMessage(ok ? t(RENDERER_COPY.draftSavedMsg) : t(RENDERER_COPY.draftLocalMsg));
      onSavedToDb?.();
    } catch (err: any) {
      setValidationBanner(err?.message || 'Unable to save draft.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!user?.email) {
      setValidationBanner('Authentication required. Please sign in to submit this form.');
      return;
    }

    const visibleFields = visiblePages
      .flatMap((p) => p.sections.flatMap((s) => s.fields))
      .map((raw) => fieldMap[raw.varName || raw.id || ''])
      .filter(Boolean);

    if (!runValidation(visibleFields)) return;

    const visibleGpsFields = visibleFields.filter((f) => f.type === 'gps');
    if (formSchema.settings.requireGpsOnSubmit && visibleGpsFields.length > 0) {
      const hasAnyGps = visibleGpsFields.some((f) => Boolean(computedValues[f.varName]?.latitude));
      if (!hasAnyGps) {
        setValidationBanner(t(RENDERER_COPY.gpsRequiredMsg));
        return;
      }
    }

    setIsSaving(true);
    setIsSubmitted(true);
    try {
      const submittedAt = new Date().toISOString();
      const summary = buildDynamicSummary();
      const payloadJson = buildStructuredPayload('SUBMITTED');

      await dbService.insertSubmission({
        clientUid: sessionUid,
        formId: formSchema.id,
        formTitle: formSchema.title.en,
        userId: user.email,
        userName: user.name,
        languageMode: bilingualMode,
        summaryText: summary,
        payloadJson,
        submittedAt,
      });

      await dbService.pushRealtimeRecord({
        clientUid: sessionUid,
        formId: formSchema.id,
        formTitle: formSchema.title.en,
        userId: user.email,
        userName: user.name,
        languageMode: bilingualMode,
        summaryText: summary,
        payloadJson,
        submittedAt,
      });

      await dbService.syncWithServer(user.email);

      setStatusMessage(t(RENDERER_COPY.submittedMsg));
      onSavedToDb?.();
    } catch (err: any) {
      setIsSubmitted(false);
      setValidationBanner(err?.message || 'Unable to save form submission.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    const blank: Record<string, any> = {};
    allFieldInstances.forEach((field) => {
      blank[field.varName] = field.getDefaultValue();
    });
    setFormValues(blank);
    setSessionUid(`${user?.email || 'anon'}_${formSchema.id}_${Date.now()}`);
    setCurrentPageIndex(0);
    setErrors({});
    setWarnings({});
    setValidationBanner(null);
    setStatusMessage(null);
    setIsSubmitted(false);
  };

  const showPrevBtn = isMultiPage && safePageIndex > 0;
  const showDraftBtn = Boolean(formSchema.settings.allowSaveDraft);

  return (
    <View
      style={[
        styles.container,
        Platform.OS === 'web' && ({ boxSizing: 'border-box' } as any),
        isMobile && styles.containerMobile,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      {onBack && (
        <View style={styles.topUtilityRow}>
          <Pressable
            onPress={onBack}
            style={[styles.backBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
          >
            <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
              {t(RENDERER_COPY.backToForms)}
            </ThemedText>
          </Pressable>
        </View>
      )}

      {/* Dynamic Form Header */}
      <View
        style={[
          styles.formBanner,
          { backgroundColor: colors.primarySoft, borderLeftColor: formSchema.accentColor },
        ]}
      >
        <ThemedText variant="heading" style={{ marginBottom: 6 }}>
          {getLocText(formSchema.title)}
        </ThemedText>
        <ThemedText variant="body" style={{ color: colors.textSecondary }}>
          {getLocText(formSchema.description)}
        </ThemedText>
        {user && (
          <View style={[styles.credentialPill, { borderTopColor: colors.divider }]}>
            <ThemedText variant="caption" style={{ fontWeight: '600', color: colors.textSecondary }}>
              {t(RENDERER_COPY.operatorLabel)}: {user.name} ({user.email})
            </ThemedText>
          </View>
        )}
      </View>

      {/* Multi-Page Stepper Progress Bar */}
      {isMultiPage && formSchema.settings.showProgress && activePage && (
        <View style={[styles.stepperCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <ThemedText variant="caption" style={{ fontWeight: '700', color: formSchema.accentColor }}>
              {t(RENDERER_COPY.stepLabel)} {safePageIndex + 1} {t(RENDERER_COPY.ofLabel)} {visiblePages.length}:{' '}
              {getLocText(activePage.title)}
            </ThemedText>
            <ThemedText variant="caption">
              {Math.round(((safePageIndex + 1) / visiblePages.length) * 100)}%
            </ThemedText>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: formSchema.accentColor,
                  width: `${((safePageIndex + 1) / visiblePages.length) * 100}%`,
                },
              ]}
            />
          </View>
        </View>
      )}

      {/* Render Sections & Fields for Active Page with Uniform Breathing Room */}
      <View style={styles.sectionsContainer}>
        {activePage?.sections.map((section) => (
          <View key={section.id} style={styles.sectionBlock}>
            {isMultiPage && (
              <ThemedText
                variant="subheading"
                style={[styles.sectionHeader, { borderBottomColor: colors.divider }]}
              >
                {getLocText(section.title)}
              </ThemedText>
            )}

            {section.fields.map((raw) => {
              const fieldInst = fieldMap[raw.varName || raw.id || ''];
              if (!fieldInst) return null;
              const renderedNode = fieldInst.render({
                bilingualMode,
                value: computedValues[fieldInst.varName],
                allValues: computedValues,
                onChange: handleFieldChange,
                colors,
                typography,
                error: errors[fieldInst.varName],
                warning: warnings[fieldInst.varName],
              });
              if (!renderedNode) return null;

              return (
                <View key={fieldInst.varName} style={styles.fieldGapWrapper}>
                  {renderedNode}
                </View>
              );
            })}
          </View>
        ))}
      </View>

      {/* Validation Alert Banner */}
      {validationBanner && (
        <View style={[styles.errorBanner, { backgroundColor: colors.surfaceAlt, borderColor: colors.error }]}>
          <ThemedText style={{ color: colors.error, fontWeight: '600', fontSize: 13.5 }}>
            ⚠ {validationBanner}
          </ThemedText>
        </View>
      )}

      {/* Navigation & Submit Action Stack (Uniform Fixed Heights, Zero Oversizing) */}
      <View style={styles.actionStack}>
        {(showPrevBtn || showDraftBtn) && (
          <View style={styles.secondaryRow}>
            {showPrevBtn && (
              <Pressable
                onPress={() => {
                  setValidationBanner(null);
                  setCurrentPageIndex((prev) => Math.max(0, prev - 1));
                }}
                style={[
                  styles.secondaryBtn,
                  { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
                ]}
              >
                <ThemedText numberOfLines={1} style={{ fontWeight: '700', fontSize: 14 }}>
                  {t(RENDERER_COPY.previousBtn)}
                </ThemedText>
              </Pressable>
            )}

            {showDraftBtn && (
              <Pressable
                disabled={isSaving}
                onPress={handleSaveDraft}
                style={[styles.secondaryBtn, { borderColor: formSchema.accentColor }]}
              >
                <ThemedText
                  numberOfLines={1}
                  style={{ color: formSchema.accentColor, fontWeight: '700', fontSize: 14 }}
                >
                  {t(RENDERER_COPY.saveDraftBtn)}
                </ThemedText>
              </Pressable>
            )}
          </View>
        )}

        {isMultiPage && !isLastPage ? (
          <Pressable
            onPress={handleNextPage}
            style={[styles.primaryBtn, { backgroundColor: formSchema.accentColor }]}
          >
            <ThemedText numberOfLines={1} style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
              {t(RENDERER_COPY.nextStepBtn)}
            </ThemedText>
          </Pressable>
        ) : (
          <Pressable
            disabled={isSaving}
            onPress={handleSubmit}
            style={[
              styles.primaryBtn,
              { backgroundColor: formSchema.accentColor, opacity: isSaving ? 0.7 : 1 },
            ]}
          >
            <ThemedText numberOfLines={1} style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
              {isSaving
                ? t(RENDERER_COPY.submittingBtn)
                : `${t(RENDERER_COPY.submitPrefix)} ${getLocText(formSchema.title)}`}
            </ThemedText>
          </Pressable>
        )}
      </View>

      {/* Success Banner */}
      {statusMessage && (
        <View style={[styles.outputBox, { backgroundColor: colors.surfaceAlt, borderColor: formSchema.accentColor }]}>
          <ThemedText style={{ color: formSchema.accentColor, fontWeight: '700', fontSize: 15, marginBottom: 4 }}>
            ✓ {statusMessage}
          </ThemedText>
          <ThemedText variant="caption" style={{ marginBottom: 12 }}>
            {t(RENDERER_COPY.recordedUnder)} {user?.name} ({user?.email}).
          </ThemedText>
          <Pressable
            onPress={handleReset}
            style={[styles.resetBtn, { borderColor: formSchema.accentColor }]}
          >
            <ThemedText variant="caption" style={{ color: formSchema.accentColor, fontWeight: '700' }}>
              {t(RENDERER_COPY.fillAnotherBtn)}
            </ThemedText>
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    maxWidth: 880,
    padding: 22,
    borderRadius: 14,
    borderWidth: 1,
  },
  containerMobile: {
    padding: 14,
    paddingBottom: 32,
    borderRadius: 12,
  },
  topUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  backBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  formBanner: { padding: 16, borderRadius: 10, borderLeftWidth: 4 },
  credentialPill: { marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  stepperCard: { marginTop: 16, padding: 14, borderRadius: 10, borderWidth: 1 },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  sectionsContainer: {
    marginTop: 22,
    width: '100%',
  },
  sectionBlock: {
    marginBottom: 16,
    width: '100%',
  },
  sectionHeader: {
    marginBottom: 18,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  fieldGapWrapper: {
    width: '100%',
    marginBottom: 18,
  },
  errorBanner: { padding: 12, borderRadius: 8, borderWidth: 1, marginBottom: 14 },
  actionStack: {
    width: '100%',
    gap: 10,
    marginTop: 12,
  },
  secondaryRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    width: '100%',
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outputBox: { marginTop: 20, padding: 16, borderRadius: 10, borderWidth: 1 },
  resetBtn: { alignSelf: 'flex-start', paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, borderWidth: 1 },
});