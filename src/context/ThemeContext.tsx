import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BilingualMode } from '../models/fields/types';

export type ThemePreference = 'light' | 'dark' | 'device';
export type FontFamilyOption =
  | 'modern'
  | 'editorial'
  | 'classic'
  | 'geometric'
  | 'humanist'
  | 'monospace';
export type FontSizeOption = 'small' | 'medium' | 'large';

export const LANGUAGE_MODES: { id: BilingualMode; shortLabel: string; label: string }[] = [
  { id: 'en+mr', shortLabel: 'EN + मराठी', label: 'EN + मराठी (Bilingual)' },
  { id: 'en+hin', shortLabel: 'EN + हिंदी', label: 'EN + हिंदी (Bilingual)' },
  { id: 'en', shortLabel: 'EN', label: 'English' },
  { id: 'mr', shortLabel: 'मराठी', label: 'मराठी' },
  { id: 'hin', shortLabel: 'हिंदी', label: 'हिंदी' },
];

export const FONT_OPTIONS: {
  id: FontFamilyOption;
  label: string;
  tag: string;
  heading: string;
  body: string;
}[] = [
  {
    id: 'modern',
    label: 'Modern Sans',
    tag: 'Plus Jakarta',
    heading: Platform.select({ web: 'Plus Jakarta Sans', default: 'sans-serif-medium' })!,
    body: Platform.select({ web: 'Plus Jakarta Sans', default: 'sans-serif' })!,
  },
  {
    id: 'editorial',
    label: 'Editorial Serif',
    tag: 'Playfair',
    heading: Platform.select({ web: 'Playfair Display', default: 'serif' })!,
    body: Platform.select({ web: 'Playfair Display', default: 'serif' })!,
  },
  {
    id: 'classic',
    label: 'Classic Book',
    tag: 'Lora',
    heading: Platform.select({ web: 'Lora', default: 'serif' })!,
    body: Platform.select({ web: 'Lora', default: 'serif' })!,
  },
  {
    id: 'geometric',
    label: 'Geometric Tech',
    tag: 'Space Grotesk',
    heading: Platform.select({ web: 'Space Grotesk', default: 'sans-serif-condensed' })!,
    body: Platform.select({ web: 'Space Grotesk', default: 'sans-serif' })!,
  },
  {
    id: 'humanist',
    label: 'Rounded UI',
    tag: 'Outfit',
    heading: Platform.select({ web: 'Outfit', default: 'sans-serif-light' })!,
    body: Platform.select({ web: 'Outfit', default: 'sans-serif' })!,
  },
  {
    id: 'monospace',
    label: 'Developer Mono',
    tag: 'JetBrains',
    heading: Platform.select({ web: 'JetBrains Mono', default: 'monospace' })!,
    body: Platform.select({ web: 'JetBrains Mono', default: 'monospace' })!,
  },
];

const sizeScaleMap: Record<FontSizeOption, { label: string; scale: number }> = {
  small: { label: 'Compact (90%)', scale: 0.92 },
  medium: { label: 'Default (100%)', scale: 1.0 },
  large: { label: 'Comfortable (112%)', scale: 1.12 },
};

const palettes = {
  light: {
    background: '#F4F6F9',
    surface: '#FFFFFF',
    surfaceAlt: '#F1F5F9',
    heroBg: '#0F172A',
    heroText: '#F8FAFC',
    heroSubtext: '#94A3B8',
    text: '#0F172A',
    textSecondary: '#475569',
    primary: '#0067C0',
    primarySoft: '#EFF6FF',
    primaryText: '#FFFFFF',
    border: '#CBD5E1',
    divider: '#E2E8F0',
    error: '#DC2626',
    success: '#16A34A',
    inputBg: '#FFFFFF',
  },
  dark: {
    background: '#09090B',
    surface: '#131316',
    surfaceAlt: '#1C1C22',
    heroBg: '#161822',
    heroText: '#F8FAFC',
    heroSubtext: '#94A3B8',
    text: '#F8FAFC',
    textSecondary: '#94A3B8',
    primary: '#3B82F6',
    primarySoft: '#1E293B',
    primaryText: '#FFFFFF',
    border: '#2A2A32',
    divider: '#202026',
    error: '#F87171',
    success: '#4ADE80',
    inputBg: '#18181D',
  },
};

interface ThemeContextType {
  preference: ThemePreference;
  resolvedMode: 'light' | 'dark';
  fontFamily: FontFamilyOption;
  fontSize: FontSizeOption;
  bilingualMode: BilingualMode;
  colors: typeof palettes.light;
  typography: {
    headingFont: string;
    bodyFont: string;
    scale: number;
    fontLabel: string;
    sizeLabel: string;
  };
  setPreference: (pref: ThemePreference) => Promise<void>;
  setFontFamily: (font: FontFamilyOption) => Promise<void>;
  setFontSize: (size: FontSizeOption) => Promise<void>;
  setBilingualMode: (mode: BilingualMode) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemScheme = useColorScheme();
  const [preference, setPrefState] = useState<ThemePreference>('device');
  const [fontFamily, setFontState] = useState<FontFamilyOption>('modern');
  const [fontSize, setSizeState] = useState<FontSizeOption>('medium');
  const [bilingualMode, setBilingualState] = useState<BilingualMode>('en+mr');

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem('settings_theme_pref'),
      AsyncStorage.getItem('settings_font_family'),
      AsyncStorage.getItem('settings_font_size'),
      AsyncStorage.getItem('settings_bilingual_mode'),
    ]).then(([savedPref, savedFont, savedSize, savedLang]) => {
      if (savedPref === 'light' || savedPref === 'dark' || savedPref === 'device') {
        setPrefState(savedPref);
      }
      if (savedFont && FONT_OPTIONS.some((f) => f.id === savedFont)) {
        setFontState(savedFont as FontFamilyOption);
      }
      if (savedSize && savedSize in sizeScaleMap) {
        setSizeState(savedSize as FontSizeOption);
      }
      if (savedLang && LANGUAGE_MODES.some((l) => l.id === savedLang)) {
        setBilingualState(savedLang as BilingualMode);
      }
    });
  }, []);

  const resolvedMode: 'light' | 'dark' =
    preference === 'device' ? (systemScheme === 'dark' ? 'dark' : 'light') : preference;

  const activeFont = FONT_OPTIONS.find((f) => f.id === fontFamily) || FONT_OPTIONS[0];

  useEffect(() => {
    const webDoc = (globalThis as { document?: any }).document;
    if (Platform.OS === 'web' && webDoc?.body) {
      webDoc.body.style.backgroundColor = palettes[resolvedMode].background;
      webDoc.body.style.color = palettes[resolvedMode].text;
      webDoc.body.style.fontFamily = activeFont.body;
    }
  }, [resolvedMode, activeFont.body]);

  const setPreference = async (pref: ThemePreference) => {
    setPrefState(pref);
    await AsyncStorage.setItem('settings_theme_pref', pref);
  };

  const setFontFamily = async (font: FontFamilyOption) => {
    setFontState(font);
    await AsyncStorage.setItem('settings_font_family', font);
  };

  const setFontSize = async (size: FontSizeOption) => {
    setSizeState(size);
    await AsyncStorage.setItem('settings_font_size', size);
  };

  const setBilingualMode = async (mode: BilingualMode) => {
    setBilingualState(mode);
    await AsyncStorage.setItem('settings_bilingual_mode', mode);
  };

  const typography = {
    headingFont: activeFont.heading,
    bodyFont: activeFont.body,
    scale: sizeScaleMap[fontSize].scale,
    fontLabel: `${activeFont.label} (${activeFont.tag})`,
    sizeLabel: sizeScaleMap[fontSize].label,
  };

  return (
    <ThemeContext.Provider
      value={{
        preference,
        resolvedMode,
        fontFamily,
        fontSize,
        bilingualMode,
        colors: palettes[resolvedMode],
        typography,
        setPreference,
        setFontFamily,
        setFontSize,
        setBilingualMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
};