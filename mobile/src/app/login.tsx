import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { AppSymbol } from '@/components/symbol';
import { Field, Sheet } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { useSettings } from '@/lib/settings';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

export default function LoginScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useI18n();
  const { signIn } = useAuth();
  const { apiBaseUrl, setApiBaseUrl } = useSettings();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [serverDraft, setServerDraft] = useState(apiBaseUrl);

  const submit = async () => {
    if (!email.trim() || !password) {
      setError(t('error.required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      router.replace('/(tabs)');
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message === 'network') setError(t('auth.network'));
      else if (message.includes('401') || message.includes('Invalid') || message.includes('invalid')) {
        setError(t('auth.invalid'));
      } else setError(message || t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.huge, paddingBottom: insets.bottom + Spacing.xxl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <GlassSurface variant="regular" radius={Radius.card} style={styles.logo}>
            <AppSymbol name="graduation" size={34} color={colors.accent} weight="semibold" />
          </GlassSurface>
          <Text style={[font('largeTitle'), { color: colors.label, textAlign: 'center' }]}>
            {t('app.name')}
          </Text>
          <Text style={[font('subhead'), { color: colors.secondaryLabel, textAlign: 'center' }]}>
            {t('auth.welcome')}
          </Text>
        </View>

        <GlassSurface style={styles.form} padded radius={Radius.card}>
          <Field
            label={t('auth.email')}
            placeholder="prenom.nom@email.com"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
          />
          <Field
            label={t('auth.password')}
            placeholder="••••••••"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            style={styles.fieldSpacing}
          />
          {error ? (
            <View style={[styles.error, { backgroundColor: colors.redMuted }]}>
              <AppSymbol name="exclamation" size={16} color={colors.red} weight="semibold" />
              <Text style={[font('footnote'), { color: colors.red, flex: 1 }]}>{error}</Text>
            </View>
          ) : null}
          <Button
            label={t('auth.signIn')}
            onPress={submit}
            loading={busy}
            icon="arrowRight"
            style={styles.submit}
          />
        </GlassSurface>

        <Pressable onPress={() => { setServerDraft(apiBaseUrl); setServerOpen(true); }} style={styles.serverRow}>
          <AppSymbol name="server" size={15} color={colors.secondaryLabel} weight="regular" />
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={1}>
            {t('auth.serverTitle')} · {apiBaseUrl.replace(/^https?:\/\//, '')}
          </Text>
        </Pressable>

        <Text style={[font('footnote'), { color: colors.tertiaryLabel, textAlign: 'center' }]}>
          {t('auth.needAccount')}
        </Text>
      </ScrollView>

      <Sheet
        visible={serverOpen}
        onClose={() => setServerOpen(false)}
        title={t('auth.serverTitle')}
        footer={
          <Button
            label={t('common.save')}
            icon="check"
            onPress={async () => {
              await setApiBaseUrl(serverDraft);
              setServerOpen(false);
            }}
          />
        }
      >
        <Field
          label={t('auth.serverTitle')}
          hint={t('auth.serverHelp')}
          placeholder="https://tutortrack.enzonic.dev/api"
          value={serverDraft}
          onChangeText={setServerDraft}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingHorizontal: Spacing.xl, gap: Spacing.xl },
  hero: { alignItems: 'center', gap: Spacing.sm },
  logo: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm },
  form: { gap: Spacing.md },
  fieldSpacing: { marginTop: 0 },
  error: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.medium,
  },
  submit: { marginTop: Spacing.xs },
  serverRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, alignSelf: 'center' },
});
