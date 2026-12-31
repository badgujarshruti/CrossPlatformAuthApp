import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Alert,
  Platform,
  useWindowDimensions,
} from 'react-native';
import {
  useTheme,
  ThemePreference,
  FontFamilyOption,
  FONT_OPTIONS,
  LANGUAGE_MODES,
} from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ThemedText } from '../components/ThemedText';
import { SettingsDropdown } from '../components/SettingsDropdown';
import { AppHeader, AppBottomBar, MainTabId } from '../components/AppHeader';
import { DynamicFormRenderer } from '../components/DynamicFormRenderer';
import { AVAILABLE_FORMS } from '../data/formsRegistry';
import { dbService, FormSubmissionRecord } from '../database/db';
import type { BilingualMode } from '../models/fields/types';

export default function HomeScreen() {
  const {
    colors,
    typography,
    preference,
    fontFamily,
    bilingualMode,
    setPreference,
    setFontFamily,
    setBilingualMode,
  } = useTheme();
  const { user, updateProfile, logout } = useAuth();
  const { width } = useWindowDimensions();
  const isMobile = width < 600;

  const [activeTab, setActiveTab] = useState<MainTabId>('dashboard');
  const [selectedFormId, setSelectedFormId] = useState<string | null>(null);
  const [resumeDraftData, setResumeDraftData] = useState<Record<string, any> | undefined>(undefined);
  const [submissions, setSubmissions] = useState<FormSubmissionRecord[]>([]);
  const [recordsView, setRecordsView] = useState<'drafts' | 'submitted'>('drafts');
  const [isEditingProfile, setIsEditingProfile] = useState(false);

  const handleSelectTab = useCallback((tab: MainTabId) => {
    setActiveTab(tab);
    if (tab !== 'survey') {
      setSelectedFormId(null);
      setResumeDraftData(undefined);
    }
    if (tab !== 'profile') {
      setIsEditingProfile(false);
    }
  }, []);

  const handleConfirmLogout = useCallback(() => {
    if (Platform.OS === 'web') {
      if (
        (globalThis as any).confirm(
          'Sign out of TaskFlow?\n\nYour saved drafts will remain safely stored.'
        )
      ) {
        logout();
      }
      return;
    }
    Alert.alert(
      'Sign Out?',
      'Are you sure you want to sign out? Your saved drafts will remain safely stored.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: logout },
      ]
    );
  }, [logout]);

  const loadUserSubmissions = useCallback(async () => {
    if (!user?.email) return;
    await dbService.syncWithServer(user.email);
    const rows = await dbService.getSubmissionsByUser(user.email);
    setSubmissions(rows);
  }, [user?.email]);

  useEffect(() => {
    loadUserSubmissions();
  }, [loadUserSubmissions, activeTab, selectedFormId]);

  const isRecordDraft = (item: FormSubmissionRecord): boolean => {
    try {
      const parsed = JSON.parse(item.payloadJson);
      if (parsed?.status === 'SUBMITTED') return false;
      if (parsed?.status === 'DRAFT' || parsed?.status === 'LIVE_DRAFT') return true;
    } catch {
      // Fallback to title/summary check
    }
    return (
      item.formTitle.includes('(Draft)') ||
      item.formTitle.includes('(Live)') ||
      item.summaryText.startsWith('[DRAFT]') ||
      item.summaryText.startsWith('[LIVE]')
    );
  };

  // Deduplicate live auto-save snapshots first, then count Synced/Pending
  const { draftRecords, submittedRecords, syncedCount, pendingSyncCount } = useMemo(() => {
    const drafts: FormSubmissionRecord[] = [];
    const submitted: FormSubmissionRecord[] = [];
    const seenLiveKeys = new Set<string>();

    for (const item of submissions) {
      if (isRecordDraft(item)) {
        const dedupKey = `${item.formId}_${item.summaryText.replace(/^\[(LIVE|DRAFT)\]\s*/i, '')}`;
        if (item.formTitle.includes('(Live)') && seenLiveKeys.has(dedupKey)) {
          continue;
        }
        seenLiveKeys.add(dedupKey);
        drafts.push(item);
      } else {
        submitted.push(item);
      }
    }

    const visibleRecords = [...drafts, ...submitted];
    let synced = 0;
    let pending = 0;
    for (const item of visibleRecords) {
      if (item.syncStatus === 'synced') synced += 1;
      else pending += 1;
    }

    return {
      draftRecords: drafts,
      submittedRecords: submitted,
      syncedCount: synced,
      pendingSyncCount: pending,
    };
  }, [submissions]);

  const activeRecordsList = recordsView === 'drafts' ? draftRecords : submittedRecords;

  const confirmAction = (title: string, message: string, onConfirm: () => void) => {
    if (Platform.OS === 'web') {
      if ((globalThis as any).confirm(`${title}\n\n${message}`)) {
        onConfirm();
      }
      return;
    }
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onConfirm },
    ]);
  };

  const handleResumeSubmission = (record: FormSubmissionRecord) => {
    try {
      const parsed = JSON.parse(record.payloadJson);
      setResumeDraftData(parsed?.fields || undefined);
    } catch {
      setResumeDraftData(undefined);
    }
    const matchedForm = AVAILABLE_FORMS.find((f) => f.id === record.formId) || AVAILABLE_FORMS[0];
    if (matchedForm) {
      setActiveTab('survey');
      setSelectedFormId(matchedForm.id);
    }
  };

  const handleDeleteSubmission = (record: FormSubmissionRecord) => {
    const isDraft = isRecordDraft(record);
    const targetKey = `${record.formId}_${record.summaryText.replace(/^\[(LIVE|DRAFT)\]\s*/i, '')}`;

    confirmAction(
      isDraft ? 'Delete Draft?' : 'Delete Submission?',
      'Are you sure you want to permanently delete this record?',
      async () => {
        // Instant UI update (also removes hidden duplicate Live snapshots)
        setSubmissions((prev) =>
          prev.filter((item) => {
            if (Number(item.id) === Number(record.id) || item.submittedAt === record.submittedAt) {
              return false;
            }
            if (isDraft && isRecordDraft(item)) {
              const itemKey = `${item.formId}_${item.summaryText.replace(/^\[(LIVE|DRAFT)\]\s*/i, '')}`;
              if (itemKey === targetKey) return false;
            }
            return true;
          })
        );

        await dbService.deleteSubmission(record);
      }
    );
  };

  const handleClearAllDrafts = () => {
    if (!user?.email) return;
    confirmAction(
      'Delete All Drafts?',
      'Are you sure you want to permanently delete all unfinished drafts?',
      async () => {
        // Instant UI update
        setSubmissions((prev) => prev.filter((item) => !isRecordDraft(item)));

        await dbService.deleteAllDrafts(user.email);
      }
    );
  };

  // Editable Profile state
  const [editName, setEditName] = useState(user?.name || '');
  const [editRole, setEditRole] = useState(user?.role || '');
  const [editBio, setEditBio] = useState(user?.bio || '');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  useEffect(() => {
    if (user) {
      setEditName(user.name);
      setEditRole(user.role);
      setEditBio(user.bio);
    }
  }, [user]);

  const handleSaveProfile = async () => {
    try {
      await updateProfile({ name: editName, role: editRole, bio: editBio });
      setIsEditingProfile(false);
      setProfileSavedMsg('Profile updated.');
      setTimeout(() => setProfileSavedMsg(''), 2500);
    } catch (e: any) {
      setProfileSavedMsg(e.message);
    }
  };

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'U';

  const activeFormSchema = AVAILABLE_FORMS.find((f) => f.id === selectedFormId) || null;

  const getCleanDescription = (rawDesc: string) => {
    if (/field types/i.test(rawDesc)) {
      return 'Complete the household survey form.';
    }
    return rawDesc;
  };

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <AppHeader activeTab={activeTab} onSelectTab={handleSelectTab} />

      <ScrollView
        contentContainerStyle={[styles.mainContent, isMobile && styles.mainContentMobile]}
        keyboardShouldPersistTaps="handled"
      >
        {/* TAB 1: DASHBOARD */}
        {activeTab === 'dashboard' && (
          <View style={styles.formHubWrapper}>
            <View style={{ paddingHorizontal: 2, paddingTop: 4 }}>
              <ThemedText variant="caption" style={{ fontWeight: '700', letterSpacing: 0.6 }}>
                {user?.name?.toUpperCase() || 'OPERATOR'}
              </ThemedText>
              <ThemedText variant="heading" style={{ marginTop: 2 }}>
                Dashboard
              </ThemedText>
            </View>

            {/* 2×2 Metrics Grid */}
            <View style={styles.metricsGrid}>
              <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <ThemedText variant="caption">Synced</ThemedText>
                <ThemedText variant="heading" style={{ color: colors.success, marginTop: 4 }}>
                  {syncedCount}
                </ThemedText>
              </View>

              <View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <ThemedText variant="caption">Pending</ThemedText>
                <ThemedText variant="heading" style={{ color: '#F59E0B', marginTop: 4 }}>
                  {pendingSyncCount}
                </ThemedText>
              </View>

              <Pressable
                onPress={() => setRecordsView('drafts')}
                style={[
                  styles.metricCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: recordsView === 'drafts' ? colors.primary : colors.border,
                  },
                ]}
              >
                <ThemedText variant="caption">Drafts</ThemedText>
                <ThemedText variant="heading" style={{ color: colors.primary, marginTop: 4 }}>
                  {draftRecords.length}
                </ThemedText>
              </Pressable>

              <Pressable
                onPress={() => setRecordsView('submitted')}
                style={[
                  styles.metricCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: recordsView === 'submitted' ? colors.primary : colors.border,
                  },
                ]}
              >
                <ThemedText variant="caption">Submitted</ThemedText>
                <ThemedText variant="heading" style={{ color: colors.text, marginTop: 4 }}>
                  {submittedRecords.length}
                </ThemedText>
              </Pressable>
            </View>

            {/* Compact Sync Bar */}
            <View style={[styles.syncCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: pendingSyncCount > 0 ? '#F59E0B' : colors.success,
                  }}
                />
                <ThemedText style={{ fontSize: 13.5, fontWeight: '600', color: colors.text }}>
                  {pendingSyncCount > 0 ? `${pendingSyncCount} pending sync` : 'All synced'}
                </ThemedText>
              </View>

              <Pressable
                onPress={loadUserSubmissions}
                style={[styles.syncBtn, { backgroundColor: colors.primary }]}
              >
                <ThemedText style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }}>
                  ↻ Sync
                </ThemedText>
              </Pressable>
            </View>

            {/* Recent Activity (Drafts | Submitted) */}
            <View style={[styles.formSelectCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.recordsHeaderRow}>
                <ThemedText variant="subheading">Recent Activity</ThemedText>
                {recordsView === 'drafts' && draftRecords.length > 0 && (
                  <Pressable onPress={handleClearAllDrafts}>
                    <ThemedText variant="caption" style={{ color: colors.error, fontWeight: '700' }}>
                      Clear Drafts
                    </ThemedText>
                  </Pressable>
                )}
              </View>

              <View
                style={[
                  styles.segmentedBar,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Pressable
                  onPress={() => setRecordsView('drafts')}
                  style={[
                    styles.segmentTab,
                    recordsView === 'drafts' && {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <ThemedText
                    numberOfLines={1}
                    style={{
                      fontSize: 13,
                      fontWeight: recordsView === 'drafts' ? '700' : '500',
                      color: recordsView === 'drafts' ? colors.primary : colors.textSecondary,
                    }}
                  >
                    Drafts ({draftRecords.length})
                  </ThemedText>
                </Pressable>

                <Pressable
                  onPress={() => setRecordsView('submitted')}
                  style={[
                    styles.segmentTab,
                    recordsView === 'submitted' && {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <ThemedText
                    numberOfLines={1}
                    style={{
                      fontSize: 13,
                      fontWeight: recordsView === 'submitted' ? '700' : '500',
                      color: recordsView === 'submitted' ? colors.primary : colors.textSecondary,
                    }}
                  >
                    Submitted ({submittedRecords.length})
                  </ThemedText>
                </Pressable>
              </View>

              {activeRecordsList.length === 0 ? (
                <View style={[styles.emptyDbBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <ThemedText variant="caption" style={{ textAlign: 'center' }}>
                    {recordsView === 'drafts' ? 'No saved drafts.' : 'No submissions yet.'}
                  </ThemedText>
                </View>
              ) : (
                activeRecordsList.map((item) => {
                  const isDraft = recordsView === 'drafts';
                  const cleanTitle =
                    item.formTitle.replace(/\s*\((Draft|Live)\)\s*/gi, '').trim() || 'Survey Entry';
                  const formattedTime = new Date(item.submittedAt).toLocaleString([], {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  });

                  return (
                    <View
                      key={`${item.id}_${item.submittedAt}`}
                      style={[styles.submissionRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                    >
                      <View style={styles.cardTopRow}>
                        <ThemedText style={{ fontWeight: '700', fontSize: 14.5, flex: 1 }}>
                          {cleanTitle}
                        </ThemedText>
                        <ThemedText
                          variant="caption"
                          style={{
                            color: item.syncStatus === 'synced' ? colors.success : '#F59E0B',
                            fontWeight: '700',
                          }}
                        >
                          {item.syncStatus === 'synced' ? '● Synced' : '○ Pending'}
                        </ThemedText>
                      </View>
                      <ThemedText variant="caption" style={{ marginTop: 2 }}>
                        {formattedTime}
                      </ThemedText>

                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                        <Pressable
                          onPress={() => handleResumeSubmission(item)}
                          style={[styles.smallActionBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                        >
                          <ThemedText variant="caption" style={{ color: '#FFFFFF', fontWeight: '700' }}>
                            {isDraft ? 'Continue →' : 'View →'}
                          </ThemedText>
                        </Pressable>
                        <Pressable
                          onPress={() => handleDeleteSubmission(item)}
                          style={[styles.smallActionBtn, { borderColor: colors.error }]}
                        >
                          <ThemedText variant="caption" style={{ color: colors.error, fontWeight: '600' }}>
                            Delete
                          </ThemedText>
                        </Pressable>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </View>
        )}

        {/* TAB 2: SURVEY */}
        {activeTab === 'survey' && (
          <>
            {activeFormSchema === null ? (
              <View style={styles.formHubWrapper}>
                <View style={{ paddingHorizontal: 2, paddingTop: 4 }}>
                  <ThemedText variant="heading">Surveys</ThemedText>
                  <ThemedText variant="caption" style={{ marginTop: 2 }}>
                    Choose a survey to start a new entry.
                  </ThemedText>
                </View>

                {AVAILABLE_FORMS.map((formItem) => {
                  const hindiTitle = formItem.title.hin || formItem.title.hi || formItem.title.en;
                  const marathiTitle = formItem.title.mr || hindiTitle;
                  const localizedTitle =
                    bilingualMode === 'en+mr'
                      ? `${formItem.title.en} / ${marathiTitle}`
                      : bilingualMode === 'en+hin'
                      ? `${formItem.title.en} / ${hindiTitle}`
                      : bilingualMode === 'mr'
                      ? marathiTitle
                      : bilingualMode === 'hin'
                      ? hindiTitle
                      : formItem.title.en;

                  const hindiDesc =
                    formItem.description.hin || formItem.description.hi || formItem.description.en;
                  const marathiDesc = formItem.description.mr || hindiDesc;
                  const rawDesc =
                    bilingualMode === 'mr'
                      ? marathiDesc
                      : bilingualMode === 'hin'
                      ? hindiDesc
                      : formItem.description.en;

                  return (
                    <Pressable
                      key={formItem.id}
                      onPress={() => {
                        setResumeDraftData(undefined);
                        setSelectedFormId(formItem.id);
                      }}
                      style={[
                        styles.formSelectCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <ThemedText variant="subheading">{localizedTitle}</ThemedText>
                      <ThemedText
                        variant="caption"
                        style={{ marginTop: 6, lineHeight: 19 }}
                      >
                        {getCleanDescription(rawDesc)}
                      </ThemedText>

                      <View style={[styles.fillFormBtn, { backgroundColor: formItem.accentColor }]}>
                        <ThemedText style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13.5 }}>
                          Start Survey →
                        </ThemedText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <DynamicFormRenderer
                formSchema={activeFormSchema}
                initialValues={resumeDraftData}
                onBack={() => {
                  setSelectedFormId(null);
                  setResumeDraftData(undefined);
                  loadUserSubmissions();
                }}
                onSavedToDb={() => {
                  loadUserSubmissions();
                }}
              />
            )}
          </>
        )}

        {/* TAB 3: PROFILE (CLEAN READ-ONLY CARD + PREFERENCES + SIGN OUT) */}
        {activeTab === 'profile' && (
          <View style={styles.formHubWrapper}>
            {/* Profile Summary Card */}
            <View
              style={[
                styles.formSelectCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.profileBanner}>
                <View style={[styles.largeAvatar, { backgroundColor: colors.primary }]}>
                  <ThemedText style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '700' }}>
                    {initials}
                  </ThemedText>
                </View>

                <View style={{ flex: 1 }}>
                  <ThemedText variant="subheading" style={{ fontSize: 19 }}>
                    {user?.name}
                  </ThemedText>
                  <ThemedText variant="caption" style={{ marginTop: 1, fontWeight: '600' }}>
                    {user?.role}
                  </ThemedText>
                  <ThemedText variant="caption" numberOfLines={1} style={{ marginTop: 1 }}>
                    {user?.email}
                  </ThemedText>
                </View>

                {!isEditingProfile && (
                  <Pressable
                    onPress={() => setIsEditingProfile(true)}
                    style={[
                      styles.smallActionBtn,
                      { borderColor: colors.border, backgroundColor: colors.surfaceAlt },
                    ]}
                  >
                    <ThemedText variant="caption" style={{ color: colors.primary, fontWeight: '700' }}>
                      Edit
                    </ThemedText>
                  </Pressable>
                )}
              </View>

              {profileSavedMsg ? (
                <View
                  style={[
                    styles.toastBox,
                    { borderColor: colors.success, backgroundColor: colors.surfaceAlt, marginTop: 12 },
                  ]}
                >
                  <ThemedText variant="caption" style={{ color: colors.success, fontWeight: '600' }}>
                    ✓ {profileSavedMsg}
                  </ThemedText>
                </View>
              ) : null}

              {!isEditingProfile && user?.bio ? (
                <ThemedText variant="caption" style={{ marginTop: 14, lineHeight: 19 }}>
                  {user.bio}
                </ThemedText>
              ) : null}

              {isEditingProfile && (
                <View style={{ marginTop: 18 }}>
                  <ThemedText variant="caption" style={styles.fieldLabel}>
                    Name
                  </ThemedText>
                  <TextInput
                    value={editName}
                    onChangeText={setEditName}
                    style={[
                      styles.input,
                      {
                        color: colors.text,
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        fontFamily: typography.bodyFont,
                      },
                    ]}
                  />

                  <ThemedText variant="caption" style={styles.fieldLabel}>
                    Role
                  </ThemedText>
                  <TextInput
                    value={editRole}
                    onChangeText={setEditRole}
                    placeholder="e.g. Field Operator"
                    placeholderTextColor={colors.textSecondary}
                    style={[
                      styles.input,
                      {
                        color: colors.text,
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        fontFamily: typography.bodyFont,
                      },
                    ]}
                  />

                  <ThemedText variant="caption" style={styles.fieldLabel}>
                    Bio
                  </ThemedText>
                  <TextInput
                    value={editBio}
                    onChangeText={setEditBio}
                    multiline
                    numberOfLines={2}
                    style={[
                      styles.input,
                      {
                        color: colors.text,
                        backgroundColor: colors.inputBg,
                        borderColor: colors.border,
                        fontFamily: typography.bodyFont,
                        minHeight: 64,
                      },
                    ]}
                  />

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                    <Pressable
                      style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.primary }]}
                      onPress={handleSaveProfile}
                    >
                      <ThemedText style={{ color: '#FFFFFF', fontWeight: '600', textAlign: 'center' }}>
                        Save
                      </ThemedText>
                    </Pressable>
                    <Pressable
                      style={[styles.primaryBtn, { flex: 1, borderWidth: 1, borderColor: colors.border }]}
                      onPress={() => setIsEditingProfile(false)}
                    >
                      <ThemedText style={{ color: colors.textSecondary, fontWeight: '600', textAlign: 'center' }}>
                        Cancel
                      </ThemedText>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>

            {/* Compact Preferences Card */}
            <View
              style={[
                styles.formSelectCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <ThemedText variant="subheading" style={{ marginBottom: 8 }}>
                Preferences
              </ThemedText>

              <SettingsDropdown<BilingualMode>
                label="Language"
                description=""
                value={bilingualMode}
                options={LANGUAGE_MODES.map((l) => ({
                  label: l.label,
                  value: l.id as BilingualMode,
                }))}
                onSelect={setBilingualMode}
              />

              <SettingsDropdown<ThemePreference>
                label="Theme"
                description=""
                value={preference}
                options={[
                  { label: 'Light', value: 'light' },
                  { label: 'Dark', value: 'dark' },
                  { label: 'Device', value: 'device' },
                ]}
                onSelect={setPreference}
              />

              <SettingsDropdown<FontFamilyOption>
                label="Font"
                description=""
                value={fontFamily}
                options={FONT_OPTIONS.map((f) => ({ label: f.label, value: f.id }))}
                onSelect={setFontFamily}
              />
            </View>

            {/* Clean Sign Out Button */}
            <Pressable
              style={[
                styles.dangerBtn,
                { borderColor: colors.error, backgroundColor: colors.surface },
              ]}
              onPress={handleConfirmLogout}
            >
              <ThemedText style={{ color: colors.error, fontWeight: '600', textAlign: 'center' }}>
                Sign Out
              </ThemedText>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <AppBottomBar activeTab={activeTab} onSelectTab={handleSelectTab} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  mainContent: { padding: 20, paddingBottom: 140, alignItems: 'center' },
  mainContentMobile: { padding: 14, paddingBottom: 150 },
  formHubWrapper: { width: '100%', maxWidth: 880, gap: 14 },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metricCard: {
    flexBasis: '47%',
    flexGrow: 1,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  syncCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  syncBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  formSelectCard: { padding: 18, borderRadius: 14, borderWidth: 1 },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  recordsHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  segmentedBar: {
    flexDirection: 'row',
    width: '100%',
    padding: 4,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
    marginBottom: 14,
  },
  segmentTab: {
    flex: 1,
    flexBasis: 0,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fillFormBtn: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 9,
    alignSelf: 'flex-start',
  },
  emptyDbBox: { padding: 18, borderRadius: 10, borderWidth: 1, alignItems: 'center' },
  submissionRow: { padding: 14, borderRadius: 10, borderWidth: 1, marginBottom: 10 },
  smallActionBtn: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 7, borderWidth: 1 },
  profileBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  largeAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  toastBox: { padding: 10, borderRadius: 8, borderWidth: 1 },
  fieldLabel: { marginBottom: 6, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 8, padding: 11, marginBottom: 12 },
  primaryBtn: { paddingVertical: 11, paddingHorizontal: 18, borderRadius: 8 },
  dangerBtn: { paddingVertical: 13, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1 },
});