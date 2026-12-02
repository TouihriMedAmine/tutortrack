/**
 * Bilingual UI (French default, English switchable) — the design skill's UX
 * writing rules apply: concrete, short, action-first wording.
 */

import { createContext, ReactNode, useContext, useMemo } from 'react';

import { Locale } from './types';

const fr = {
  'app.name': 'TutorTrack',
  'app.tagline': 'Cours particuliers',

  'common.save': 'Enregistrer',
  'common.cancel': 'Annuler',
  'common.delete': 'Supprimer',
  'common.edit': 'Modifier',
  'common.add': 'Ajouter',
  'common.close': 'Fermer',
  'common.back': 'Retour',
  'common.retry': 'Réessayer',
  'common.loading': 'Chargement…',
  'common.confirm': 'Confirmer',
  'common.optional': 'facultatif',
  'common.none': 'Aucun',
  'common.today': "Aujourd'hui",
  'common.tomorrow': 'Demain',
  'common.yesterday': 'Hier',
  'common.sessions': 'séances',
  'common.session': 'séance',
  'common.minutes': 'min',
  'common.hours': 'h',
  'common.all': 'Toutes',
  'common.error': 'Une erreur est survenue',
  'common.saved': 'Enregistré',
  'common.empty': 'Rien à afficher',
  'common.refresh': 'Actualiser',

  'auth.signIn': 'Se connecter',
  'auth.signOut': 'Se déconnecter',
  'auth.email': 'Adresse e-mail',
  'auth.password': 'Mot de passe',
  'auth.welcome': 'Content de vous revoir',
  'auth.subtitle': 'Connectez-vous pour suivre les cours et les devoirs.',
  'auth.invalid': 'E-mail ou mot de passe incorrect.',
  'auth.network': 'Serveur injoignable. Vérifiez l’adresse du serveur.',
  'auth.serverTitle': 'Serveur',
  'auth.serverHelp': 'Adresse de l’API TutorTrack (par défaut : tutortrack.enzonic.dev).',
  'auth.needAccount': 'Pas encore de compte ? Demandez-le à votre professeur.',

  'tabs.home': 'Accueil',
  'tabs.sessions': 'Séances',
  'tabs.homework': 'Devoirs',
  'tabs.notifications': 'Notifications',
  'tabs.profile': 'Profil',

  'home.greeting': 'Bonjour {name}',
  'home.nextSession': 'Prochaine séance',
  'home.noNextSession': 'Aucune séance planifiée',
  'home.pendingHomework': 'Devoirs en attente',
  'home.allCaughtUp': 'Tout est à jour. Beau travail !',
  'home.reviewNeeded': 'Devoirs à corriger',
  'home.lowBalance': 'Solde faible',
  'home.students': 'Élèves',
  'home.sessionsThisWeek': 'Séances cette semaine',
  'home.quickActions': 'Actions rapides',
  'home.addStudent': 'Nouvel élève',
  'home.addSession': 'Planifier une séance',
  'home.assignHomework': 'Donner un devoir',
  'home.logPayment': 'Enregistrer un paiement',
  'home.manageStudents': 'Gérer les élèves',
  'home.myChildren': 'Mes enfants',
  'home.seeAll': 'Tout voir',

  'sessions.title': 'Séances',
  'sessions.new': 'Nouvelle séance',
  'sessions.subject': 'Matière',
  'sessions.subjectPlaceholder': 'Mathématiques',
  'sessions.date': 'Date et heure',
  'sessions.duration': 'Durée',
  'sessions.status': 'Statut',
  'sessions.planned': 'Planifiée',
  'sessions.done': 'Terminée',
  'sessions.cancelled': 'Annulée',
  'sessions.markDone': 'Marquer terminée',
  'sessions.markCancelled': 'Annuler la séance',
  'sessions.upcoming': 'À venir',
  'sessions.past': 'Passées',
  'sessions.empty': 'Aucune séance pour le moment.',
  'sessions.selectStudent': 'Élève',
  'sessions.notes': 'Notes',

  'homework.title': 'Devoirs',
  'homework.new': 'Nouveau devoir',
  'homework.assign': 'Donner un devoir',
  'homework.instructions': 'Consignes',
  'homework.instructionsPlaceholder': 'Exercices 1 à 5, page 42',
  'homework.due': 'Échéance',
  'homework.dueNone': 'Sans échéance',
  'homework.assigned': 'À faire',
  'homework.submitted': 'Envoyé',
  'homework.approved': 'Corrigé',
  'homework.rejected': 'À refaire',
  'homework.submit': 'Envoyer le travail',
  'homework.resubmit': 'Envoyer une nouvelle photo',
  'homework.takePhoto': 'Prendre une photo',
  'homework.fromLibrary': 'Choisir dans la galerie',
  'homework.empty': 'Aucun devoir.',
  'homework.assignedAt': 'Donné le {date}',
  'homework.submittedAt': 'Envoyé le {date}',
  'homework.reviewedAt': 'Corrigé le {date}',
  'homework.photos': 'Photos du travail',
  'homework.review': 'Corriger',
  'homework.approve': 'Approuver',
  'homework.reject': 'À refaire',
  'homework.reviewNote': 'Commentaire',
  'homework.reviewNotePlaceholder': 'Presque ! Il manque l’exercice 4.',
  'homework.waitingReview': 'En attente de correction',
  'homework.noPhotos': 'Aucune photo envoyée.',

  // The daily reminders, worded exactly like the server's own 19:00/19:05 jobs.
  'reminder.homeworkTitle': 'Il te reste du travail à envoyer',
  'reminder.homeworkBody': '{title} — envoie une photo de ton travail.',
  'reminder.homeworkRejectedTitle': 'Ton devoir est à refaire — envoie une nouvelle photo',
  'reminder.homeworkRejectedBody': '{title} — renvoie une photo de ton travail corrigé.',
  'reminder.paymentTitle': 'Pense à recharger les séances',

  'notifications.title': 'Notifications',
  'notifications.markAllRead': 'Tout marquer comme lu',
  'notifications.empty': 'Aucune notification.',
  'notifications.unreadCount': '{count} non lues',

  'profile.title': 'Profil',
  'profile.account': 'Compte',
  'profile.language': 'Langue',
  'profile.languageFr': 'Français',
  'profile.languageEn': 'English',
  'profile.server': 'Serveur',
  'profile.push': 'Notifications push',
  'profile.pushEnabled': 'Activées sur cet appareil',
  'profile.pushDisabled': 'Désactivées',
  'profile.enablePush': 'Activer',
  'profile.signOut': 'Se déconnecter',
  'profile.role.moderator': 'Professeur',
  'profile.role.student': 'Élève',
  'profile.role.parent': 'Parent',
  'profile.version': 'Version',

  'students.title': 'Élèves et parents',
  'students.newStudent': 'Nouvel élève',
  'students.newParent': 'Nouveau parent',
  'students.fullName': 'Nom complet',
  'students.email': 'E-mail',
  'students.phone': 'Téléphone',
  'students.password': 'Mot de passe',
  'students.linkParent': 'Parent',
  'students.noParent': 'Aucun parent',
  'students.parentOf': 'Parent de',
  'students.balance': 'Solde',
  'sessionsLeft': '{count} séances restantes',
  'sessionsLeftOne': '1 séance restante',
  'students.paid': '{amount} payés',
  'students.topUp': 'Recharger',
  'students.newAccount': 'Créer un compte',
  'students.archived': 'Archivé',
  'students.empty': 'Aucun compte. Créez votre premier élève.',
  'students.parentEmpty': 'Aucun parent.',

  'payment.title': 'Paiement',
  'payment.amount': 'Montant',
  'payment.sessionsCount': 'Nombre de séances',
  'payment.method': 'Mode',
  'payment.methodCash': 'Espèces',
  'payment.methodTransfer': 'Virement',
  'payment.methodOther': 'Autre',
  'payment.paidAt': 'Date du paiement',
  'payment.log': 'Enregistrer un paiement',
  'payment.note': 'Note',
  'payment.none': 'Aucun paiement enregistré.',
  'payment.dueSoon': 'Il reste {count} séances — pensez à recharger.',

  'error.network': 'Serveur injoignable.',
  'error.unauthorized': 'Session expirée. Reconnectez-vous.',
  'error.forbidden': 'Action non autorisée.',
  'error.notFound': 'Introuvable.',
  'error.generic': 'Une erreur est survenue.',
  'error.required': 'Champ obligatoire.',
} as const;

export type TranslationKey = keyof typeof fr;

const en: Record<TranslationKey, string> = {
  'app.name': 'TutorTrack',
  'app.tagline': 'Private tutoring',

  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.add': 'Add',
  'common.close': 'Close',
  'common.back': 'Back',
  'common.retry': 'Retry',
  'common.loading': 'Loading…',
  'common.confirm': 'Confirm',
  'common.optional': 'optional',
  'common.none': 'None',
  'common.today': 'Today',
  'common.tomorrow': 'Tomorrow',
  'common.yesterday': 'Yesterday',
  'common.sessions': 'sessions',
  'common.session': 'session',
  'common.minutes': 'min',
  'common.hours': 'h',
  'common.all': 'All',
  'common.error': 'Something went wrong',
  'common.saved': 'Saved',
  'common.empty': 'Nothing to show',
  'common.refresh': 'Refresh',

  'auth.signIn': 'Sign in',
  'auth.signOut': 'Sign out',
  'auth.email': 'Email address',
  'auth.password': 'Password',
  'auth.welcome': 'Welcome back',
  'auth.subtitle': 'Sign in to track your lessons and homework.',
  'auth.invalid': 'Wrong email or password.',
  'auth.network': 'Server unreachable. Check the server address.',
  'auth.serverTitle': 'Server',
  'auth.serverHelp': 'TutorTrack API address (default: tutortrack.enzonic.dev).',
  'auth.needAccount': 'No account yet? Ask your teacher.',

  'tabs.home': 'Home',
  'tabs.sessions': 'Sessions',
  'tabs.homework': 'Homework',
  'tabs.notifications': 'Notifications',
  'tabs.profile': 'Profile',

  'home.greeting': 'Hello {name}',
  'home.nextSession': 'Next session',
  'home.noNextSession': 'No session planned',
  'home.pendingHomework': 'Pending homework',
  'home.allCaughtUp': 'All caught up. Great work!',
  'home.reviewNeeded': 'Homework to review',
  'home.lowBalance': 'Low balance',
  'home.students': 'Students',
  'home.sessionsThisWeek': 'Sessions this week',
  'home.quickActions': 'Quick actions',
  'home.addStudent': 'New student',
  'home.addSession': 'Schedule a session',
  'home.assignHomework': 'Assign homework',
  'home.logPayment': 'Record a payment',
  'home.manageStudents': 'Manage students',
  'home.myChildren': 'My children',
  'home.seeAll': 'See all',

  'sessions.title': 'Sessions',
  'sessions.new': 'New session',
  'sessions.subject': 'Subject',
  'sessions.subjectPlaceholder': 'Mathematics',
  'sessions.date': 'Date and time',
  'sessions.duration': 'Duration',
  'sessions.status': 'Status',
  'sessions.planned': 'Planned',
  'sessions.done': 'Done',
  'sessions.cancelled': 'Cancelled',
  'sessions.markDone': 'Mark as done',
  'sessions.markCancelled': 'Cancel session',
  'sessions.upcoming': 'Upcoming',
  'sessions.past': 'Past',
  'sessions.empty': 'No sessions for now.',
  'sessions.selectStudent': 'Student',
  'sessions.notes': 'Notes',

  'homework.title': 'Homework',
  'homework.new': 'New homework',
  'homework.assign': 'Assign homework',
  'homework.instructions': 'Instructions',
  'homework.instructionsPlaceholder': 'Exercises 1 to 5, page 42',
  'homework.due': 'Due',
  'homework.dueNone': 'No due date',
  'homework.assigned': 'To do',
  'homework.submitted': 'Submitted',
  'homework.approved': 'Approved',
  'homework.rejected': 'To redo',
  'homework.submit': 'Submit work',
  'homework.resubmit': 'Send a new photo',
  'homework.takePhoto': 'Take a photo',
  'homework.fromLibrary': 'Choose from library',
  'homework.empty': 'No homework.',
  'homework.assignedAt': 'Assigned on {date}',
  'homework.submittedAt': 'Submitted on {date}',
  'homework.reviewedAt': 'Reviewed on {date}',
  'homework.photos': 'Work photos',
  'homework.review': 'Review',
  'homework.approve': 'Approve',
  'homework.reject': 'Ask to redo',
  'homework.reviewNote': 'Feedback',
  'homework.reviewNotePlaceholder': 'Almost! Exercise 4 is missing.',
  'homework.waitingReview': 'Waiting for review',
  'homework.noPhotos': 'No photo sent yet.',

  // The daily reminders, worded exactly like the server's own 19:00/19:05 jobs.
  'reminder.homeworkTitle': 'You still have work to submit',
  'reminder.homeworkBody': '{title} — upload a photo of your work.',
  'reminder.homeworkRejectedTitle': 'Your homework was sent back — upload a new photo',
  'reminder.homeworkRejectedBody': '{title} — upload a new photo of the corrected work.',
  'reminder.paymentTitle': 'Time to top up your sessions',

  'notifications.title': 'Notifications',
  'notifications.markAllRead': 'Mark all as read',
  'notifications.empty': 'No notifications.',
  'notifications.unreadCount': '{count} unread',

  'profile.title': 'Profile',
  'profile.account': 'Account',
  'profile.language': 'Language',
  'profile.languageFr': 'Français',
  'profile.languageEn': 'English',
  'profile.server': 'Server',
  'profile.push': 'Push notifications',
  'profile.pushEnabled': 'Enabled on this device',
  'profile.pushDisabled': 'Disabled',
  'profile.enablePush': 'Enable',
  'profile.signOut': 'Sign out',
  'profile.role.moderator': 'Teacher',
  'profile.role.student': 'Student',
  'profile.role.parent': 'Parent',
  'profile.version': 'Version',

  'students.title': 'Students and parents',
  'students.newStudent': 'New student',
  'students.newParent': 'New parent',
  'students.fullName': 'Full name',
  'students.email': 'Email',
  'students.phone': 'Phone',
  'students.password': 'Password',
  'students.linkParent': 'Parent',
  'students.noParent': 'No parent',
  'students.parentOf': 'Parent of',
  'students.balance': 'Balance',
  'sessionsLeft': '{count} sessions left',
  'sessionsLeftOne': '1 session left',
  'students.paid': '{amount} paid',
  'students.topUp': 'Top up',
  'students.newAccount': 'Create an account',
  'students.archived': 'Archived',
  'students.empty': 'No accounts yet. Create your first student.',
  'students.parentEmpty': 'No parents.',

  'payment.title': 'Payment',
  'payment.amount': 'Amount',
  'payment.sessionsCount': 'Number of sessions',
  'payment.method': 'Method',
  'payment.methodCash': 'Cash',
  'payment.methodTransfer': 'Bank transfer',
  'payment.methodOther': 'Other',
  'payment.paidAt': 'Payment date',
  'payment.log': 'Record a payment',
  'payment.note': 'Note',
  'payment.none': 'No payment recorded.',
  'payment.dueSoon': '{count} sessions left — time to top up.',

  'error.network': 'Server unreachable.',
  'error.unauthorized': 'Session expired. Please sign in again.',
  'error.forbidden': 'Action not allowed.',
  'error.notFound': 'Not found.',
  'error.generic': 'Something went wrong.',
  'error.required': 'Required field.',
};

const dictionaries: Record<Locale, Record<TranslationKey, string>> = { fr, en };

export type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

interface I18nValue {
  t: Translate;
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18nValue | null>(null);

export function I18nProvider({
  locale,
  setLocale,
  children,
}: {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  children: ReactNode;
}) {
  const value = useMemo<I18nValue>(() => {
    const dict = dictionaries[locale] ?? dictionaries.fr;
    const t: Translate = (key, params) => {
      let text: string = dict[key] ?? dictionaries.fr[key] ?? key;
      if (params) {
        for (const [name, replacement] of Object.entries(params)) {
          text = text.split(`{${name}}`).join(String(replacement));
        }
      }
      return text;
    };
    return { t, locale, setLocale };
  }, [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}

/** Locale-aware date formatting (fr-FR / en-GB). */
export function formatDate(iso: string, locale: Locale, withTime = false): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : null),
  }).format(date);
}

export function formatDateTime(iso: string, locale: Locale): string {
  return formatDate(iso, locale, true);
}

/** Formats minor units (cents) as a currency amount. */
export function formatMoney(cents: number, locale: Locale, currency = 'MAD'): string {
  return new Intl.NumberFormat(locale === 'fr' ? 'fr-MA' : 'en-MA', {
    style: 'currency',
    currency,
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
