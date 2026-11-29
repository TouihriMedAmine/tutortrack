import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { BackButton, Screen } from '@/components/screen';
import { AppSymbol } from '@/components/symbol';
import { Field, Sheet, StatusChip } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n, formatDateTime } from '@/lib/i18n';
import { homeworkTone } from '@/components/cards';
import { Homework, HomeworkPhoto } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { GlassSurface } from '@/theme/glass';
import { Radius, Spacing, font } from '@/theme/tokens';

export default function HomeworkDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const homeworkId = Number(id);
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const colors = useTheme();
  const router = useRouter();

  const [homework, setHomework] = useState<Homework | null>(null);
  const [photos, setPhotos] = useState<HomeworkPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [note, setNote] = useState('');
  const [decision, setDecision] = useState<'approve' | 'reject'>('approve');

  const isModerator = user?.role === 'moderator';
  const isStudent = user?.role === 'student';

  const load = useCallback(async () => {
    try {
      const result = await api.getHomework(homeworkId);
      setHomework(result.homework);
      setPhotos(result.photos);
      setError(null);
    } catch {
      setError(t('error.generic'));
    } finally {
      setLoading(false);
    }
  }, [homeworkId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const pickAndUpload = async (source: 'camera' | 'library') => {
    setBusy(true);
    setError(null);
    try {
      const permission =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(t('error.forbidden'));
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.8,
              allowsMultipleSelection: true,
              selectionLimit: 5,
            });

      if (result.canceled || !result.assets?.length) return;

      const files = result.assets.map((asset, index) => ({
        uri: asset.uri,
        name: asset.fileName ?? `homework-${Date.now()}-${index}.jpg`,
        type: asset.mimeType ?? 'image/jpeg',
      }));

      await api.submitHomeworkPhotos(homeworkId, files);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      await load();
    } catch (err) {
      setError(err instanceof Error && err.message === 'network' ? t('error.network') : t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  const review = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.reviewHomework(homeworkId, decision, note.trim() || undefined);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setReviewOpen(false);
      setNote('');
      await load();
    } catch {
      setError(t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  if (!homework) {
    return (
      <Screen title={t('homework.title')}>
        <Text style={[font('body'), { color: colors.secondaryLabel }]}>
          {loading ? t('common.loading') : (error ?? t('error.notFound'))}
        </Text>
      </Screen>
    );
  }

  const tone = homeworkTone(homework.status);
  const canSubmit = isStudent && (homework.status === 'assigned' || homework.status === 'rejected');
  const canReview = isModerator && homework.status === 'submitted';

  return (
    <Screen
      title={homework.title}
      subtitle={t(`homework.${homework.status}` as never)}
      right={<StatusChip label={t(`homework.${homework.status}` as never)} tone={tone} />}
      scroll={false}
      contentStyle={styles.scrollContent}
    >
      <View style={styles.topBar}>
        <BackButton label={t('common.back')} onPress={() => router.back()} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {homework.instructions ? (
          <GlassSurface radius={Radius.large} padded>
            <Text style={[font('body'), { color: colors.label }]}>{homework.instructions}</Text>
          </GlassSurface>
        ) : null}

        <GlassSurface radius={Radius.large} padded style={styles.meta}>
          <MetaLine label={t('homework.due')} value={homework.due_at ? formatDateTime(homework.due_at, locale) : t('homework.dueNone')} />
          <MetaLine label={t('homework.assigned')} value={formatDateTime(homework.assigned_at, locale)} />
          {homework.submitted_at ? (
            <MetaLine label={t('homework.submitted')} value={formatDateTime(homework.submitted_at, locale)} />
          ) : null}
          {homework.reviewed_at ? (
            <MetaLine label={t('homework.reviewedAt')} value={formatDateTime(homework.reviewed_at, locale)} />
          ) : null}
        </GlassSurface>

        {homework.reviewer_note ? (
          <GlassSurface radius={Radius.large} padded style={[styles.note, { backgroundColor: colors.orangeMuted }]}>
            <AppSymbol name="info" size={16} color={colors.orange} weight="semibold" />
            <Text style={[font('footnote'), { color: colors.orange, flex: 1 }]}>{homework.reviewer_note}</Text>
          </GlassSurface>
        ) : null}

        <Text style={[font('footnote'), { color: colors.secondaryLabel, textTransform: 'uppercase' }]}>
          {t('homework.photos').toUpperCase()}
        </Text>
        {photos.length === 0 ? (
          <GlassSurface radius={Radius.large} padded>
            <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('homework.noPhotos')}</Text>
          </GlassSurface>
        ) : (
          <View style={styles.photoGrid}>
            {photos.map((photo) => (
              <Image
                key={photo.id}
                source={{ uri: photo.url }}
                style={styles.photo}
                contentFit="cover"
                transition={200}
              />
            ))}
          </View>
        )}

        {error ? (
          <View style={[styles.error, { backgroundColor: colors.redMuted }]}>
            <Text style={[font('footnote'), { color: colors.red }]}>{error}</Text>
          </View>
        ) : null}

        {canSubmit ? (
          <View style={styles.actions}>
            <Button
              label={t('homework.takePhoto')}
              icon="camera"
              onPress={() => void pickAndUpload('camera')}
              loading={busy}
            />
            <Button
              label={t('homework.fromLibrary')}
              tone="glass"
              icon="photo"
              onPress={() => void pickAndUpload('library')}
              disabled={busy}
            />
          </View>
        ) : null}

        {canReview ? (
          <Button
            label={t('homework.review')}
            icon="checkCircle"
            onPress={() => setReviewOpen(true)}
          />
        ) : null}
      </ScrollView>

      <Sheet
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title={t('homework.review')}
        footer={
          <View style={styles.actions}>
            <Button
              label={t('homework.approve')}
              icon="check"
              onPress={() => {
                setDecision('approve');
                void review();
              }}
              loading={busy}
            />
            <Button
              label={t('homework.reject')}
              tone="destructive"
              icon="xCircle"
              onPress={() => {
                setDecision('reject');
                void review();
              }}
              disabled={busy}
            />
          </View>
        }
      >
        <Field
          label={t('homework.reviewNote')}
          placeholder={t('homework.reviewNotePlaceholder')}
          value={note}
          onChangeText={setNote}
          multiline
          numberOfLines={3}
        />
      </Sheet>
    </Screen>
  );
}

function MetaLine({ label, value }: { label: string; value: string }) {
  const colors = useTheme();
  return (
    <View style={styles.metaLine}>
      <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{label}</Text>
      <Text style={[font('footnote'), { color: colors.label, flex: 1, textAlign: 'right' }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 },
  scroll: { paddingHorizontal: Spacing.xl, gap: Spacing.lg, paddingBottom: Spacing.huge },
  topBar: { paddingHorizontal: Spacing.xl, paddingBottom: Spacing.sm },
  meta: { gap: Spacing.sm },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  note: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  photo: { width: 104, height: 104, borderRadius: Radius.medium, backgroundColor: 'rgba(120,120,128,0.2)' },
  error: { padding: Spacing.md, borderRadius: Radius.medium },
  actions: { gap: Spacing.sm },
});
