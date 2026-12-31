import React, { useState, useRef } from 'react';
import {
  View,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { ThemedText } from '../components/ThemedText';
import { AppHeader } from '../components/AppHeader';

const UI_COPY = {
  welcomeBack: {
    en: 'TaskFlow',
    mr: 'TaskFlow',
    hin: 'TaskFlow',
  },
  subtitle: {
    en: 'Sign in to access your surveys and drafts',
    mr: 'तुमचे सर्वेक्षण आणि ड्राफ्ट वापरण्यासाठी साइन इन करा',
    hin: 'अपने सर्वेक्षण और ड्राफ़्ट तक पहुँचने के लिए साइन इन करें',
  },
  emailPlaceholder: {
    en: 'Email address',
    mr: 'ईमेल पत्ता',
    hin: 'ईमेल पता',
  },
  passwordPlaceholder: {
    en: 'Password',
    mr: 'पासवर्ड',
    hin: 'पासवर्ड',
  },
  show: {
    en: 'Show',
    mr: 'दाखवा',
    hin: 'दिखाएँ',
  },
  hide: {
    en: 'Hide',
    mr: 'लपवा',
    hin: 'छिपाएँ',
  },
  signIn: {
    en: 'Sign In',
    mr: 'साइन इन करा',
    hin: 'साइन इन करें',
  },
  noAccount: {
    en: "Don't have an account?",
    mr: 'अद्याप खाते नाही का?',
    hin: 'क्या आपका खाता नहीं है?',
  },
  createAccount: {
    en: 'Sign Up',
    mr: 'साइन अप करा',
    hin: 'साइन अप करें',
  },
};

export default function LoginScreen({ navigation }: any) {
  const { colors, typography, bilingualMode } = useTheme();
  const { login } = useAuth();
  const { width } = useWindowDimensions();
  const isCompact = width < 480;

  const scrollRef = useRef<ScrollView>(null);
  const passwordInputRef = useRef<TextInput>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const t = (entry: { en: string; mr: string; hin: string }) => {
    if (bilingualMode === 'mr') return entry.mr;
    if (bilingualMode === 'hin') return entry.hin;
    if (bilingualMode === 'en+mr') return `${entry.en} / ${entry.mr}`;
    if (bilingualMode === 'en+hin') return `${entry.en} / ${entry.hin}`;
    return entry.en;
  };

  const isFilled = email.trim().length > 0 && password.length > 0;

  const handleLogin = async () => {
    if (!isFilled || isSubmitting) return;
    setIsSubmitting(true);
    try {
      setError('');
      await login(email, password);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    }, 150);
  };

  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <AppHeader />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 16}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.scrollArea,
            isCompact && styles.scrollAreaCompact,
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Main Login Card */}
          <View
            style={[
              styles.card,
              isCompact && styles.cardCompact,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Centered Brand Mark & Subtitle */}
            <View style={styles.brandBlock}>
              <View style={[styles.logoBadge, { backgroundColor: colors.primary }]}>
                <ThemedText style={styles.logoText}>TF</ThemedText>
              </View>
              <ThemedText variant="heading" style={styles.title}>
                {t(UI_COPY.welcomeBack)}
              </ThemedText>
              <ThemedText variant="caption" style={styles.subtitle}>
                {t(UI_COPY.subtitle)}
              </ThemedText>
            </View>

            {error ? (
              <View
                style={[
                  styles.errorBox,
                  { borderColor: colors.error, backgroundColor: colors.surfaceAlt },
                ]}
              >
                <ThemedText
                  style={{
                    color: colors.error,
                    fontSize: 12.5 * typography.scale,
                    textAlign: 'center',
                  }}
                >
                  {error}
                </ThemedText>
              </View>
            ) : null}

            <TextInput
              placeholder={t(UI_COPY.emailPlaceholder)}
              placeholderTextColor={colors.textSecondary}
              value={email}
              onChangeText={(val) => {
                setEmail(val);
                if (error) setError('');
              }}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              returnKeyType="next"
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              style={[
                styles.input,
                Platform.OS === 'web' && ({ boxSizing: 'border-box' } as any),
                {
                  color: colors.text,
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  fontFamily: typography.bodyFont,
                  fontSize: 14.5 * typography.scale,
                },
              ]}
            />

            <View
              style={[
                styles.passwordRow,
                { borderColor: colors.border, backgroundColor: colors.inputBg },
              ]}
            >
              <TextInput
                ref={passwordInputRef}
                placeholder={t(UI_COPY.passwordPlaceholder)}
                placeholderTextColor={colors.textSecondary}
                value={password}
                onChangeText={(val) => {
                  setPassword(val);
                  if (error) setError('');
                }}
                onFocus={scrollToBottom}
                onSubmitEditing={handleLogin}
                returnKeyType="done"
                secureTextEntry={!showPassword}
                style={[
                  styles.passwordInput,
                  Platform.OS === 'web' &&
                    ({ boxSizing: 'border-box', outlineStyle: 'none' } as any),
                  {
                    color: colors.text,
                    fontFamily: typography.bodyFont,
                    fontSize: 14.5 * typography.scale,
                  },
                ]}
              />
              {password.length > 0 ? (
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeBtn}
                >
                  <ThemedText
                    variant="caption"
                    style={{ color: colors.text, fontWeight: '700' }}
                  >
                    {showPassword ? t(UI_COPY.hide) : t(UI_COPY.show)}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>

            <Pressable
              onPress={handleLogin}
              disabled={!isFilled || isSubmitting}
              style={({ pressed }) => [
                styles.button,
                {
                  backgroundColor: colors.primary,
                  opacity: !isFilled || isSubmitting ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <ThemedText style={styles.buttonText}>
                  {t(UI_COPY.signIn)}
                </ThemedText>
              )}
            </Pressable>
          </View>

          {/* Instagram-style Bottom Switcher Card */}
          <View
            style={[
              styles.switchCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <ThemedText variant="caption" style={{ fontSize: 13.5 }}>
              {t(UI_COPY.noAccount)}{' '}
            </ThemedText>
            <Pressable onPress={() => navigation.navigate('Signup')}>
              <ThemedText
                style={{
                  color: colors.primary,
                  fontWeight: '700',
                  fontSize: 13.5,
                }}
              >
                {t(UI_COPY.createAccount)}
              </ThemedText>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  flex: { flex: 1 },
  scrollArea: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 28,
  },
  scrollAreaCompact: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 60,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 26,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardCompact: {
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 24,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  title: {
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    textAlign: 'center',
    maxWidth: 260,
    lineHeight: 18,
  },
  errorBox: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
  },
  input: {
    width: '100%',
    height: 46,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  passwordRow: {
    width: '100%',
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 8,
    marginBottom: 18,
  },
  passwordInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingHorizontal: 14,
  },
  eyeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  button: {
    width: '100%',
    height: 46,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14.5,
  },
  switchCard: {
    width: '100%',
    maxWidth: 400,
    marginTop: 12,
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
});