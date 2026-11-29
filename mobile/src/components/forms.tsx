/**
 * Creation sheets — new session, new homework, new account, payment.
 * Shared by the dashboard and the list screens.
 */

import DateTimePicker from '@react-native-community/datetimepicker';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button, Chip } from '@/components/button';
import { Field, Sheet } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/hooks/use-theme';
import { Radius, Spacing, font } from '@/theme/tokens';
import { User } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/* Student picker                                                             */
/* -------------------------------------------------------------------------- */

function StudentPicker({
  students,
  value,
  onChange,
}: {
  students: User[];
  value: number | null;
  onChange: (id: number) => void;
}) {
  const { t } = useI18n();
  if (students.length === 0) {
    return <Text style={[font('footnote'), { color: '#FF3B30' }]}>{t('students.empty')}</Text>;
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {students.map((student) => (
        <Chip
          key={student.id}
          label={student.full_name}
          selected={value === student.id}
          onPress={() => onChange(student.id)}
        />
      ))}
    </ScrollView>
  );
}

/* -------------------------------------------------------------------------- */
/* New session                                                                */
/* -------------------------------------------------------------------------- */

export function NewSessionSheet({
  visible,
  onClose,
  students,
  defaultStudentId = null,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  students: User[];
  defaultStudentId?: number | null;
  onCreated?: () => void;
}) {
  const { t } = useI18n();
  const colors = useTheme();
  const [studentId, setStudentId] = useState<number | null>(defaultStudentId);
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState(() => new Date(Date.now() + 24 * 3600 * 1000));
  const [showDate, setShowDate] = useState(false);
  const [duration, setDuration] = useState('60');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setStudentId(defaultStudentId ?? students[0]?.id ?? null);
      setError(null);
      setSubject('');
      setDate(new Date(Date.now() + 24 * 3600 * 1000));
      setDuration('60');
    }
  }, [visible, defaultStudentId, students]);

  const submit = async () => {
    if (!studentId) {
      setError(t('error.required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createSession({
        student_id: studentId,
        subject: subject.trim() || t('sessions.subject'),
        scheduled_at: date.toISOString(),
        duration_min: Number(duration) || 60,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 0 ? t('error.network') : t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('sessions.new')}
      footer={<Button label={t('common.save')} icon="check" onPress={submit} loading={busy} />}
    >
      <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('sessions.selectStudent')}</Text>
      <StudentPicker students={students} value={studentId} onChange={setStudentId} />
      <Field
        label={t('sessions.subject')}
        placeholder={t('sessions.subjectPlaceholder')}
        value={subject}
        onChangeText={setSubject}
      />
      <Field
        label={t('sessions.date')}
        value={date.toLocaleString()}
        onPress={() => setShowDate(true)}
        editable={false}
      />
      {showDate ? (
        <DateTimePicker
          value={date}
          mode="datetime"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(event, next) => {
            if (Platform.OS === 'android') setShowDate(false);
            if (next) setDate(next);
          }}
        />
      ) : null}
      <Field
        label={t('sessions.duration')}
        value={duration}
        onChangeText={setDuration}
        keyboardType="number-pad"
        hint={`${duration || 0} ${t('common.minutes')}`}
      />
      {error ? <ErrorText message={error} /> : null}
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */
/* New homework                                                               */
/* -------------------------------------------------------------------------- */

export function NewHomeworkSheet({
  visible,
  onClose,
  students,
  defaultStudentId = null,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  students: User[];
  defaultStudentId?: number | null;
  onCreated?: () => void;
}) {
  const { t } = useI18n();
  const colors = useTheme();
  const [studentId, setStudentId] = useState<number | null>(defaultStudentId);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [due, setDue] = useState<Date | null>(null);
  const [showDue, setShowDue] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setStudentId(defaultStudentId ?? students[0]?.id ?? null);
      setTitle('');
      setInstructions('');
      setDue(null);
      setError(null);
    }
  }, [visible, defaultStudentId, students]);

  const submit = async () => {
    if (!studentId || !title.trim()) {
      setError(t('error.required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createHomework({
        student_id: studentId,
        title: title.trim(),
        instructions: instructions.trim() || undefined,
        due_at: due ? due.toISOString() : null,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 0 ? t('error.network') : t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('homework.new')}
      footer={<Button label={t('common.save')} icon="check" onPress={submit} loading={busy} />}
    >
      <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('sessions.selectStudent')}</Text>
      <StudentPicker students={students} value={studentId} onChange={setStudentId} />
      <Field
        label={t('homework.title')}
        placeholder={t('homework.instructionsPlaceholder')}
        value={title}
        onChangeText={setTitle}
      />
      <Field
        label={t('homework.instructions')}
        placeholder={t('homework.instructionsPlaceholder')}
        value={instructions}
        onChangeText={setInstructions}
        multiline
        numberOfLines={3}
        style={styles.multiline}
      />
      <Field
        label={t('homework.due')}
        value={due ? due.toLocaleString() : t('homework.dueNone')}
        onPress={() => setShowDue(true)}
        editable={false}
      />
      {showDue ? (
        <DateTimePicker
          value={due ?? new Date()}
          mode="datetime"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(event, next) => {
            if (Platform.OS === 'android') setShowDue(false);
            if (next) setDue(next);
          }}
        />
      ) : null}
      {error ? <ErrorText message={error} /> : null}
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */
/* New account (student / parent)                                             */
/* -------------------------------------------------------------------------- */

export function NewAccountSheet({
  visible,
  onClose,
  parents,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  parents: User[];
  onCreated?: () => void;
}) {
  const { t } = useI18n();
  const colors = useTheme();
  const [role, setRole] = useState<'student' | 'parent'>('student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [parentId, setParentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setRole('student');
      setFullName('');
      setEmail('');
      setPassword('');
      setPhone('');
      setParentId(null);
      setError(null);
    }
  }, [visible]);

  const submit = async () => {
    if (!fullName.trim() || !email.trim() || !password) {
      setError(t('error.required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createUser({
        email: email.trim(),
        password,
        full_name: fullName.trim(),
        role,
        phone: phone.trim() || undefined,
        parent_id: role === 'student' && parentId ? parentId : undefined,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 0 ? t('error.network') : t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('students.newAccount')}
      footer={<Button label={t('common.save')} icon="check" onPress={submit} loading={busy} />}
    >
      <View style={styles.chipRow}>
        <Chip label={t('students.newStudent')} selected={role === 'student'} onPress={() => setRole('student')} />
        <Chip label={t('students.newParent')} selected={role === 'parent'} onPress={() => setRole('parent')} />
      </View>
      <Field
        label={t('students.fullName')}
        placeholder="Yasmine El Amrani"
        value={fullName}
        onChangeText={setFullName}
      />
      <Field
        label={t('students.email')}
        placeholder="yasmine@example.com"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
      />
      <Field
        label={t('students.password')}
        placeholder="••••••••"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
      />
      <Field
        label={t('students.phone')}
        placeholder="0600000000"
        value={phone}
        onChangeText={setPhone}
        keyboardType="phone-pad"
      />
      {role === 'student' ? (
        <>
          <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('students.linkParent')}</Text>
          <View style={styles.chipRow}>
            <Chip label={t('students.noParent')} selected={parentId === null} onPress={() => setParentId(null)} />
            {parents.map((parent) => (
              <Chip
                key={parent.id}
                label={parent.full_name}
                selected={parentId === parent.id}
                onPress={() => setParentId(parent.id)}
              />
            ))}
          </View>
        </>
      ) : null}
      {error ? <ErrorText message={error} /> : null}
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */
/* Payment                                                                    */
/* -------------------------------------------------------------------------- */

export function PaymentSheet({
  visible,
  onClose,
  studentId,
  studentName,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  studentId: number | null;
  studentName?: string;
  onCreated?: () => void;
}) {
  const { t } = useI18n();
  const colors = useTheme();
  const [amount, setAmount] = useState('');
  const [sessionsCount, setSessionsCount] = useState('');
  const [method, setMethod] = useState<'cash' | 'transfer' | 'other'>('cash');
  const [paidAt, setPaidAt] = useState(() => new Date());
  const [showDate, setShowDate] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setAmount('');
      setSessionsCount('');
      setMethod('cash');
      setPaidAt(new Date());
      setNote('');
      setError(null);
    }
  }, [visible]);

  const submit = async () => {
    if (!studentId) {
      setError(t('error.required'));
      return;
    }
    const cents = Math.round(Number(amount) * 100);
    const count = Number(sessionsCount);
    if (!Number.isFinite(cents) || cents <= 0 || !Number.isFinite(count) || count <= 0) {
      setError(t('error.required'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.createPayment({
        student_id: studentId,
        amount_cents: cents,
        sessions_count: count,
        paid_at: paidAt.toISOString(),
        method,
        note: note.trim() || undefined,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 0 ? t('error.network') : t('error.generic'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={studentName ? `${t('payment.log')} · ${studentName}` : t('payment.log')}
      footer={<Button label={t('common.save')} icon="check" onPress={submit} loading={busy} />}
    >
      <Field
        label={`${t('payment.amount')} (MAD)`}
        placeholder="500"
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
      />
      <Field
        label={t('payment.sessionsCount')}
        placeholder="10"
        value={sessionsCount}
        onChangeText={setSessionsCount}
        keyboardType="number-pad"
      />
      <Text style={[font('footnote'), { color: colors.secondaryLabel }]}>{t('payment.method')}</Text>
      <View style={styles.chipRow}>
        <Chip label={t('payment.methodCash')} selected={method === 'cash'} onPress={() => setMethod('cash')} />
        <Chip
          label={t('payment.methodTransfer')}
          selected={method === 'transfer'}
          onPress={() => setMethod('transfer')}
        />
        <Chip label={t('payment.methodOther')} selected={method === 'other'} onPress={() => setMethod('other')} />
      </View>
      <Field
        label={t('payment.paidAt')}
        value={paidAt.toLocaleString()}
        onPress={() => setShowDate(true)}
        editable={false}
      />
      {showDate ? (
        <DateTimePicker
          value={paidAt}
          mode="datetime"
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(event, next) => {
            if (Platform.OS === 'android') setShowDate(false);
            if (next) setPaidAt(next);
          }}
        />
      ) : null}
      <Field label={t('payment.note')} value={note} onChangeText={setNote} />
      {error ? <ErrorText message={error} /> : null}
    </Sheet>
  );
}

/* -------------------------------------------------------------------------- */

function ErrorText({ message }: { message: string }) {
  const colors = useTheme();
  return (
    <View style={[styles.error, { backgroundColor: colors.redMuted }]}>
      <Text style={[font('footnote'), { color: colors.red }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  multiline: { minHeight: 88, paddingTop: Spacing.md, textAlignVertical: 'top' },
  error: { padding: Spacing.md, borderRadius: Radius.medium },
});
