import React, { useState } from 'react';
import {
  View,
  Pressable,
  StyleSheet,
  Platform,
  Modal,
  StatusBar,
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
import { ThemedText } from './ThemedText';
import type { BilingualMode } from '../models/fields/types';

export type MainTabId = 'dashboard' | 'survey' | 'profile';

interface AppHeaderProps {
  activeTab?: MainTabId;
  onSelectTab?: (tab: MainTabId) => void;
}

const ANDROID_TOP_PAD = Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + 8 : 12;

const HEADER_COPY = {
  tabs: {
    dashboard: {
      label: { en: 'Dashboard', mr: 'डॅशबोर्ड', hin: 'डैशबोर्ड' },
      compact: { en: 'Dashboard', mr: 'डॅशबोर्ड', hin: 'डैशबोर्ड' },
    },
    survey: {
      label: { en: 'Survey', mr: 'सर्वेक्षण', hin: 'सर्वेक्षण' },
      compact: { en: 'Survey', mr: 'सर्वेक्षण', hin: 'सर्वेक्षण' },
    },
    profile: {
      label: { en: 'Profile', mr: 'प्रोफाइल', hin: 'प्रोफ़ाइल' },
      compact: { en: 'Profile', mr: 'प्रोफाइल', hin: 'प्रोफ़ाइल' },
    },
  },
  themeMode: { en: 'THEME MODE', mr: 'थीम मोड', hin: 'थीम मोड' },
  light: { en: 'Light', mr: 'लाईट', hin: 'लाइट' },
  dark: { en: 'Dark', mr: 'डार्क', hin: 'डार्क' },
  device: { en: 'Device', mr: 'डिव्हाइस', hin: 'डिवाइस' },
  typography: { en: 'TYPOGRAPHY', mr: 'फॉन्ट शैली', hin: 'फ़ॉन्ट शैली' },
};

const NAV_TAB_IDS: MainTabId[] = ['dashboard', 'survey', 'profile'];

export const AppHeader: React.FC<AppHeaderProps> = ({ activeTab, onSelectTab }) => {
  const {
    colors,
    preference,
    fontFamily,
    bilingualMode,
    setPreference,
    setFontFamily,
    setBilingualMode,
  } = useTheme();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const isCompact = width < 760;

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);

  const t = (entry: { en: string; mr: string; hin: string }) => {
    if (bilingualMode === 'mr') return entry.mr;
    if (bilingualMode === 'hin') return entry.hin;
    if (bilingualMode === 'en+mr') return `${entry.en} / ${entry.mr}`;
    if (bilingualMode === 'en+hin') return `${entry.en} / ${entry.hin}`;
    return entry.en;
  };

  const tCompact = (entry: { en: string; mr: string; hin: string }) => {
    if (bilingualMode === 'mr') return entry.mr;
    if (bilingualMode === 'hin') return entry.hin;
    return entry.en;
  };

  const activeLangObj =
    LANGUAGE_MODES.find((l) => l.id === bilingualMode) || LANGUAGE_MODES[0];

  const preferenceLabel =
    preference === 'light'
      ? tCompact(HEADER_COPY.light)
      : preference === 'dark'
      ? tCompact(HEADER_COPY.dark)
      : tCompact(HEADER_COPY.device);

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: colors.surface,
          borderBottomColor: colors.divider,
          paddingTop: Platform.OS === 'web' ? 12 : ANDROID_TOP_PAD,
        },
      ]}
    >
      <View style={styles.topRow}>
        <Pressable onPress={() => onSelectTab?.('dashboard')} style={styles.brand}>
          <View style={[styles.logoBadge, { backgroundColor: colors.primary }]}>
            <ThemedText style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>TF</ThemedText>
          </View>
          <ThemedText variant="subheading" style={{ fontSize: isCompact ? 15.5 : 17 }}>
            TaskFlow
          </ThemedText>
        </Pressable>

        {!isCompact && user && onSelectTab ? (
          <View style={styles.desktopNav}>
            {NAV_TAB_IDS.map((tabId) => {
              const isActive = activeTab === tabId;
              return (
                <Pressable
                  key={tabId}
                  onPress={() => onSelectTab(tabId)}
                  style={[
                    styles.desktopTab,
                    isActive && { borderBottomColor: colors.primary, borderBottomWidth: 2 },
                  ]}
                >
                  <ThemedText
                    style={{
                      color: isActive ? colors.primary : colors.textSecondary,
                      fontWeight: isActive ? '700' : '500',
                      fontSize: 14,
                    }}
                  >
                    {t(HEADER_COPY.tabs[tabId].label)}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <View style={styles.rightControls}>
          {!user ? (
            <>
              <Pressable
                onPress={() => setLangMenuOpen(true)}
                style={[
                  styles.iconBtn,
                  {
                    borderColor: langMenuOpen ? colors.primary : colors.border,
                    backgroundColor: langMenuOpen ? colors.primarySoft : colors.surfaceAlt,
                  },
                ]}
              >
                <ThemedText
                  variant="caption"
                  numberOfLines={1}
                  style={{ fontWeight: '600', color: colors.text, fontSize: isCompact ? 11.5 : 12.5 }}
                >
                  {activeLangObj.shortLabel}
                </ThemedText>
              </Pressable>

              <Pressable
                onPress={() => setDisplayMenuOpen(true)}
                style={[
                  styles.iconBtn,
                  {
                    borderColor: displayMenuOpen ? colors.primary : colors.border,
                    backgroundColor: displayMenuOpen ? colors.primarySoft : colors.surfaceAlt,
                  },
                ]}
              >
                <ThemedText
                  variant="caption"
                  numberOfLines={1}
                  style={{ fontWeight: '600', color: colors.text, fontSize: isCompact ? 11.5 : 12.5 }}
                >
                  Aa · {preferenceLabel}
                </ThemedText>
              </Pressable>
            </>
          ) : !isCompact ? (
            <ThemedText
              variant="caption"
              numberOfLines={1}
              style={{ fontWeight: '600', color: colors.textSecondary, maxWidth: 140 }}
            >
              {user.name}
            </ThemedText>
          ) : null}
        </View>
      </View>

      {!user ? (
        <Modal
          visible={langMenuOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setLangMenuOpen(false)}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setLangMenuOpen(false)}>
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                styles.popoverCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.popoverHeader}>
                <ThemedText variant="caption" style={styles.popoverLabel}>
                  LANGUAGE / भाषा निवडा
                </ThemedText>
                <Pressable onPress={() => setLangMenuOpen(false)} style={{ padding: 4 }}>
                  <ThemedText variant="caption" style={{ color: colors.textSecondary, fontWeight: '700' }}>
                    ✕
                  </ThemedText>
                </Pressable>
              </View>

              {LANGUAGE_MODES.map((lang) => {
                const active = bilingualMode === lang.id;
                return (
                  <Pressable
                    key={lang.id}
                    onPress={() => {
                      setBilingualMode(lang.id as BilingualMode);
                      setLangMenuOpen(false);
                    }}
                    style={[styles.fontRow, active && { backgroundColor: colors.primarySoft }]}
                  >
                    <ThemedText
                      style={{
                        fontSize: 14,
                        fontWeight: active ? '700' : '500',
                        color: active ? colors.primary : colors.text,
                      }}
                    >
                      {lang.label}
                    </ThemedText>
                    {active ? (
                      <ThemedText style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
                        ✓
                      </ThemedText>
                    ) : null}
                  </Pressable>
                );
              })}
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}

      {!user ? (
        <Modal
          visible={displayMenuOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setDisplayMenuOpen(false)}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setDisplayMenuOpen(false)}>
            <Pressable
              onPress={(e) => e.stopPropagation()}
              style={[
                styles.popoverCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.popoverHeader}>
                <ThemedText variant="caption" style={styles.popoverLabel}>
                  {t(HEADER_COPY.themeMode)}
                </ThemedText>
                <Pressable onPress={() => setDisplayMenuOpen(false)} style={{ padding: 4 }}>
                  <ThemedText variant="caption" style={{ color: colors.textSecondary, fontWeight: '700' }}>
                    ✕
                  </ThemedText>
                </Pressable>
              </View>

              <View style={styles.segmentedRow}>
                {(['light', 'dark', 'device'] as ThemePreference[]).map((m) => {
                  const active = preference === m;
                  const modeText =
                    m === 'light'
                      ? tCompact(HEADER_COPY.light)
                      : m === 'dark'
                      ? tCompact(HEADER_COPY.dark)
                      : tCompact(HEADER_COPY.device);
                  return (
                    <Pressable
                      key={m}
                      onPress={() => setPreference(m)}
                      style={[
                        styles.segmentBtn,
                        {
                          backgroundColor: active ? colors.primary : colors.surfaceAlt,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <ThemedText
                        variant="caption"
                        style={{
                          color: active ? '#FFFFFF' : colors.text,
                          fontWeight: active ? '600' : '400',
                        }}
                      >
                        {modeText}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </View>

              <ThemedText variant="caption" style={[styles.popoverLabel, { marginTop: 14, marginBottom: 6 }]}>
                {t(HEADER_COPY.typography)}
              </ThemedText>
              {FONT_OPTIONS.map((f) => {
                const active = fontFamily === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setFontFamily(f.id as FontFamilyOption)}
                    style={[styles.fontRow, active && { backgroundColor: colors.primarySoft }]}
                  >
                    <ThemedText
                      style={{
                        fontSize: 13.5,
                        fontWeight: active ? '700' : '500',
                        color: active ? colors.primary : colors.text,
                      }}
                    >
                      {f.label} ({f.tag})
                    </ThemedText>
                    {active ? (
                      <ThemedText style={{ color: colors.primary, fontSize: 13, fontWeight: '700' }}>
                        ✓
                      </ThemedText>
                    ) : null}
                  </Pressable>
                );
              })}
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
};

/**
 * Clean 3-tab bottom navigation bar: Dashboard, Survey, Profile.
 * Settings and Sign Out live inside Profile with a confirmation dialog.
 */
export const AppBottomBar: React.FC<AppHeaderProps> = ({ activeTab, onSelectTab }) => {
  const { colors, bilingualMode } = useTheme();
  const { user } = useAuth();

  if (!user || !onSelectTab) return null;

  const tCompact = (entry: { en: string; mr: string; hin: string }) => {
    if (bilingualMode === 'mr') return entry.mr;
    if (bilingualMode === 'hin') return entry.hin;
    return entry.en;
  };

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : 'U';

  return (
    <View
      style={[
        styles.igBottomBar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.divider,
        },
      ]}
    >
      <View style={styles.igBottomInner}>
        {NAV_TAB_IDS.map((tabId) => {
          const isActive = activeTab === tabId;
          const isProfile = tabId === 'profile';

          return (
            <Pressable
              key={tabId}
              onPress={() => onSelectTab(tabId)}
              style={({ pressed }) => [styles.igTabItem, pressed && { opacity: 0.6 }]}
            >
              {isProfile ? (
                <View
                  style={[
                    styles.igAvatarRing,
                    { borderColor: isActive ? colors.text : 'transparent' },
                  ]}
                >
                  <View
                    style={[
                      styles.igAvatarInner,
                      { backgroundColor: isActive ? colors.primary : colors.surfaceAlt },
                    ]}
                  >
                    <ThemedText
                      style={{
                        color: isActive ? '#FFFFFF' : colors.textSecondary,
                        fontSize: 10,
                        fontWeight: '700',
                      }}
                    >
                      {initials}
                    </ThemedText>
                  </View>
                </View>
              ) : (
                <View style={styles.igIconWrap}>
                  {tabId === 'dashboard' && (
                    <View style={styles.igGridIcon}>
                      {[0, 1, 2, 3].map((idx) => (
                        <View
                          key={idx}
                          style={[
                            styles.igGridCell,
                            {
                              borderColor: isActive ? colors.text : colors.textSecondary,
                              backgroundColor: isActive ? colors.text : 'transparent',
                            },
                          ]}
                        />
                      ))}
                    </View>
                  )}
                  {tabId === 'survey' && (
                    <View
                      style={[
                        styles.igSquareIcon,
                        {
                          borderColor: isActive ? colors.text : colors.textSecondary,
                          borderWidth: isActive ? 2.2 : 1.5,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.igLine,
                          { backgroundColor: isActive ? colors.text : colors.textSecondary },
                        ]}
                      />
                      <View
                        style={[
                          styles.igLineShort,
                          { backgroundColor: isActive ? colors.text : colors.textSecondary },
                        ]}
                      />
                    </View>
                  )}
                </View>
              )}

              <ThemedText
                numberOfLines={1}
                style={{
                  color: isActive ? colors.text : colors.textSecondary,
                  fontWeight: isActive ? '700' : '400',
                  fontSize: 11,
                  letterSpacing: 0.1,
                  marginTop: 4,
                }}
              >
                {tCompact(HEADER_COPY.tabs[tabId].compact)}
              </ThemedText>

              <View
                style={[
                  styles.igActiveDot,
                  { backgroundColor: isActive ? colors.text : 'transparent' },
                ]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

export default AppHeader;

const styles = StyleSheet.create({
  header: { borderBottomWidth: 1, width: '100%' },
  topRow: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 8,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  logoBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  desktopNav: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  desktopTab: { paddingVertical: 6 },
  rightControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    justifyContent: 'flex-end',
  },
  iconBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    flexShrink: 1,
  },
  igBottomBar: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'android' ? 48 : Platform.OS === 'ios' ? 24 : 10,
  },
  igBottomInner: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  igTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  igIconWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  igSquareIcon: {
    width: 19,
    height: 20,
    borderRadius: 4.5,
    padding: 3.5,
    justifyContent: 'center',
    gap: 2.5,
  },
  igLine: { height: 1.5, width: '100%', borderRadius: 1 },
  igLineShort: { height: 1.5, width: '65%', borderRadius: 1 },
  igGridIcon: {
    width: 19,
    height: 19,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2.5,
  },
  igGridCell: { width: 8, height: 8, borderRadius: 2, borderWidth: 1.4 },
  igAvatarRing: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  igAvatarInner: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  igActiveDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 3,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.28)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  popoverCard: {
    width: '100%',
    maxWidth: 320,
    padding: 18,
    borderRadius: 14,
    borderWidth: 1,
    elevation: 12,
  },
  popoverHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  popoverLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.7 },
  segmentedRow: { flexDirection: 'row', gap: 6 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 6,
    borderWidth: 1,
    alignItems: 'center',
  },
  fontRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 4,
  },
});