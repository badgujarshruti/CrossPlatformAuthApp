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

const SIGNUP_COPY = {
  title: {
    en: 'Create account',
    mr: 'नवीन खाते तयार करा',
    hin: 'नया खाता बनाएँ',
  },
  subtitle: {
    en: 'Fill in your details to get started with TaskFlow',
    mr: 'सुरू करण्यासाठी तुमचा तपशील भरा',
    hin: 'शुरू करने के लिए अपना विवरण भरें',
  },
  namePlaceholder: {
    en: 'Full name',
    mr: 'पूर्ण नाव',
    hin: 'पूरा नाम',
  },
  emailPlaceholder: {
    en: 'Email address',
    mr: 'ईमेल पत्ता',
    hin: 'ईमेल पता',
  },
  passwordPlaceholder: {
    en: 'Create strong password',
    mr: 'मजबूत पासवर्ड तयार करा',
    hin: 'मज़बूत पासवर्ड बनाएँ',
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
  ruleLength: {
    en: 'At least 8 characters',
    mr: 'किमान ८ अक्षरे असावीत',
    hin: 'कम से कम 8 अक्षर हों',
  },
  ruleCase: {
    en: 'Uppercase & lowercase letters',
    mr: 'मोठी (Uppercase) आणि लहान (Lowercase) अक्षरे',
    hin: 'बड़े और छोटे अक्षर शामिल हों',
  },
  ruleNumber: {
    en: 'At least one number (0-9)',
    mr: 'किमान एक अंक (0-9) असावा',
    hin: 'कम से कम एक अंक (0-9) हो',
  },
  ruleSymbol: {
    en: 'One special symbol (@$!%*?&#)',
    mr: 'किमान एक विशेष चिन्ह (@$!%*?&#) असावे',
    hin: 'एक विशेष चिह्न (@$!%*?&#) हो',
  },
  confirmPlaceholder: {
    en: 'Confirm password',
    mr: 'पासवर्डची पुष्टी करा',
    hin: 'पासवर्ड की पुष्टि करें',
  },
  createBtn: {
    en: 'Create Account',
    mr: 'खाते तयार करा',
    hin: 'खाता बनाएँ',
  },
  alreadyAccount: {
    en: 'Already have an account?',
    mr: 'आधीच खाते आहे का?',
    hin: 'क्या पहले से खाता है?',
  },
  signIn: {
    en: 'Sign In',
    mr: 'साइन इन करा',
    hin: 'साइन इन करें',
  },
};

export default function SignupScreen({ navigation }: any) {
  const { colors, typography, bilingualMode } = useTheme();
  const { signup } = useAuth();
  const { width } = useWindowDimensions();
  const isCompact = width < 480;

  const scrollRef = useRef<ScrollView>(null);
  const emailInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);
  const confirmInputRef = useRef<TextInput>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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

  const rules = [
    { key: 'len', label: t(SIGNUP_COPY.ruleLength), met: password.length >= 8 },
    { key: 'case', label: t(SIGNUP_COPY.ruleCase), met: /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { key: 'num', label: t(SIGNUP_COPY.ruleNumber), met: /\d/.test(password) },
    { key: 'sym', label: t(SIGNUP_COPY.ruleSymbol), met: /[@$!%*?&#^()_\-+=]/.test(password) },
  ];

  const isFilled =
    name.trim().length > 0 &&
    email.trim().length > 0 &&
    password.length > 0 &&
    confirmPassword.length > 0;

  const handleSignup = async () => {
    if (!isFilled || isSubmitting) return;
    setIsSubmitting(true);
    try {
      setError('');
      await signup(name, email, password, confirmPassword);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const scrollToOffset = (y: number) => {
    setTimeout(() => {
      scrollRef.current?.scrollTo({ y, animated: true });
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
          {/* Main Sign Up Card */}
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
                {t(SIGNUP_COPY.title)}
              </ThemedText>
              <ThemedText variant="caption" style={styles.subtitle}>
                {t(SIGNUP_COPY.subtitle)}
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
              placeholder={t(SIGNUP_COPY.namePlaceholder)}
              placeholderTextColor={colors.textSecondary}
              value={name}
              onChangeText={(val) => {
                setName(val);
                if (error) setError('');
              }}
              autoCapitalize="words"
              returnKeyType="next"
              onSubmitEditing={() => emailInputRef.current?.focus()}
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

            <TextInput
              ref={emailInputRef}
              placeholder={t(SIGNUP_COPY.emailPlaceholder)}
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
              onFocus={() => scrollToOffset(80)}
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
                placeholder={t(SIGNUP_COPY.passwordPlaceholder)}
                placeholderTextColor={colors.textSecondary}
                value={password}
                onChangeText={(val) => {
                  setPassword(val);
                  if (error) setError('');
                }}
                onFocus={() => scrollToOffset(170)}
                onSubmitEditing={() => confirmInputRef.current?.focus()}
                returnKeyType="next"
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
                    {showPassword ? t(SIGNUP_COPY.hide) : t(SIGNUP_COPY.show)}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>

            {/* Compact Live Password Checklist */}
            <View
              style={[
                styles.rulesBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.divider },
              ]}
            >
              {rules.map((rule) => (
                <ThemedText
                  key={rule.key}
                  variant="caption"
                  style={{
                    color: rule.met ? colors.success : colors.textSecondary,
                    marginBottom: 2,
                    fontSize: 12,
                  }}
                >
                  {rule.met ? '✓' : '○'} {rule.label}
                </ThemedText>
              ))}
            </View>

            <TextInput
              ref={confirmInputRef}
              placeholder={t(SIGNUP_COPY.confirmPlaceholder)}
              placeholderTextColor={colors.textSecondary}
              value={confirmPassword}
              onChangeText={(val) => {
                setConfirmPassword(val);
                if (error) setError('');
              }}
              onFocus={() => scrollToOffset(280)}
              onSubmitEditing={handleSignup}
              returnKeyType="done"
              secureTextEntry={!showPassword}
              style={[
                styles.input,
                Platform.OS === 'web' && ({ boxSizing: 'border-box' } as any),
                {
                  color: colors.text,
                  backgroundColor: colors.inputBg,
                  borderColor:
                    confirmPassword.length > 0 && confirmPassword !== password
                      ? colors.error
                      : colors.border,
                  fontFamily: typography.bodyFont,
                  fontSize: 14.5 * typography.scale,
                  marginBottom: 18,
                },
              ]}
            />

            <Pressable
              onPress={handleSignup}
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
                  {t(SIGNUP_COPY.createBtn)}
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
              {t(SIGNUP_COPY.alreadyAccount)}{' '}
            </ThemedText>
            <Pressable onPress={() => navigation.navigate('Login')}>
              <ThemedText
                style={{
                  color: colors.primary,
                  fontWeight: '700',
                  fontSize: 13.5,
                }}
              >
                {t(SIGNUP_COPY.signIn)}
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
    paddingBottom: 100,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    paddingHorizontal: 28,
    paddingTop: 30,
    paddingBottom: 24,
    borderRadius: 14,
    borderWidth: 1,
  },
  cardCompact: {
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 22,
  },
  brandBlock: {
    alignItems: 'center',
    marginBottom: 20,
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
    marginBottom: 12,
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
    marginBottom: 10,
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
  rulesBox: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 12,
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