import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, Chip } from '@/components/button';
import { Screen } from '@/components/screen';
import { AppSymbol } from '@/components/symbol';
import { Avatar, Field, Sheet } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { enablePush } from '@/lib/push';
import { useSettings } from '@/lib/settings';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { t, locale } = useI18n();
  const { setLocale } = useSettings();
  const colors = useTheme();
  const router = useRouter();

  const { apiBaseUrl, setApiBaseUrl } = useSettings();
  const [serverOpen, setServerOpen] = useState(false);
  const [serverDraft, setServerDraft] = useState(apiBaseUrl);
  const [pushOn, setPushOn] = useState(Boolean(user?.push_token));
  const [pushBusy, setPushBusy] = useState(false);

  if (!user) return null;

  const roleLabel =
    user.role === 'moderator'
      ? t('profile.role.moderator')
      : user.role === 'student'
        ? t('profile.role.student')
        : t('profile.role.parent');

  const togglePush = async (next: boolean) => {
    setPushBusy(true);
    if (next) {
      const result = await enablePush();
      setPushOn(result.ok);
    } else {
      setPushOn(false);
    }
    setPushBusy(false);
  };

  return (
    <Screen title={t('profile.title')}>
      <GlassSurface radius={Radius.card} padded>
        <View style={styles.identity}>
          <Avatar name={user.full_name} size={62} />
          <View style={styles.identityText}>
            <Text style={[font('title3'), { color: colors.label }]} numberOfLines={1}>
              {user.full_name}
            </Text>
            <Text style={[font('footnote'), { color: colors.secondaryLabel }]} numberOfLines={1}>
              {user.email}
            </Text>
            <Text style={[font('caption1'), { color: colors.tertiaryLabel }]}>{roleLabel}</Text>
          </View>
        </View>
      </GlassSurface>

      <Text style={[font('footnote'), { color: colors.secondaryLabel, textTransform: 'uppercase' }]}>
        {t('profile.language').toUpperCase()}
      </Text>
      <View style={styles.row}>
        <Chip label={t('profile.languageFr')} selected={locale === 'fr'} onPress={() => void setLocale('fr')} />
        <Chip label={t('profile.languageEn')} selected={locale === 'en'} onPress={() => void setLocale('en')} />
      </View>

      <Text style={[font('footnote'), { color: colors.secondaryLabel, textTransform: 'uppercase' }]}>
        {t('profile.server').toUpperCase()}
      </Text>
      <Pressable
        onPress={() => {
          setServerDraft(apiBaseUrl);
          setServerOpen(true);
        }}
        style={({ pressed }) => (pressed ? { opacity: 0.65 } : null)}
      >
        <GlassSurface radius={Radius.large} style={styles.settingRow}>
          <View style={[styles.settingIcon, { backgroundColor: colors.fill }]}>
            <AppSymbol name="server" size={18} color={colors.label} />
          </View>
          <View style={styles.settingText}>
            <Text style={[font('body'), { color: colors.label }]} numberOfLines={1}>
              {apiBaseUrl.replace(/^https?:\/\//, '')}
            </Text>
            <Text style={[font('caption1'), { color: colors.secondaryLabel }]}>{t('auth.serverHelp')}</Text>
          </View>
          <AppSymbol name="chevronRight" size={16} color={colors.tertiaryLabel} weight="semibold" />
        </GlassSurface>
      </Pressable>

      <Text style={[font('footnote'), { color: colors.secondaryLabel, textTransform: 'uppercase' }]}>
        {t('profile.push').toUpperCase()}
      </Text>
      <GlassSurface radius={Radius.large} style={styles.settingRow}>
        <View style={[styles.settingIcon, { backgroundColor: pushOn ? colors.greenMuted : colors.fill }]}>
          <AppSymbol name={pushOn ? 'bell' : 'bellSlash'} size={18} color={pushOn ? colors.green : colors.label} />
        </View>
        <View style={styles.settingText}>
          <Text style={[font('body'), { color: colors.label }]}>
            {pushOn ? t('profile.pushEnabled') : t('profile.pushDisabled')}
          </Text>
          <Text style={[font('caption1'), { color: colors.secondaryLabel }]}>
            {t('home.pendingHomework')} · 19:00
          </Text>
        </View>
        <Switch
          value={pushOn}
          disabled={pushBusy}
          onValueChange={(next) => void togglePush(next)}
          trackColor={{ true: colors.accent, false: colors.fill }}
        />
      </GlassSurface>

      <Button
        label={t('profile.signOut')}
        tone="destructive"
        icon="signout"
        onPress={async () => {
          await signOut();
          router.replace('/login');
        }}
      />

      <Text style={[font('caption1'), styles.version, { color: colors.tertiaryLabel }]}>
        {t('profile.version')} 1.0.0
      </Text>

      <Sheet
        visible={serverOpen}
        onClose={() => setServerOpen(false)}
        title={t('profile.server')}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.lg },
  identityText: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', gap: Spacing.sm },
  settingRow: {
    padding: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  settingIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.small + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingText: { flex: 1, gap: 2 },
  version: { textAlign: 'center', marginTop: Spacing.sm },
});
