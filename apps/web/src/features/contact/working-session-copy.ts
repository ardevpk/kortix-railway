import { useTranslations } from '@/i18n/use-translations';

export const WORKING_SESSION_PATH = '/working-session';

export const workingSessionCopy = {
  cta: 'Book a working session',
  solutions: 'Solutions',
  email: 'Work email',
  continue: 'Continue',
  errorEmail: 'Enter a valid email address.',
  formTitle: 'Tell us about the workflow',
  formDescription: 'One real task is enough. We’ll use it to prepare for your call.',
  goal: 'What would you like an agent to do?',
  goalPlaceholder: 'For example, match invoices to purchase orders and flag exceptions.',
  errorGoal: 'Tell us what you want the agent to do.',
  skipSize: 'Prefer not to say',
  submit: 'Save and pick a time',
  saveError: 'We couldn’t save your details. They’re still here. Please try again.',
  saved: 'Details received. Pick a time for your call.',
  calendarLoading: 'Loading available times…',
  calendarUnavailable: 'The calendar didn’t load here. Your details are saved.',
  calendarDetails: 'Choose a time for a 30-minute call with the Kortix team.',
  openCalendar: 'Open calendar in a new tab',
  privacyNote: 'We’ll use your details to prepare and follow up on this session.',
  privacyLink: 'Privacy policy',
  title: 'Bring one workflow.',
  titleMuted: 'See how it runs on Kortix.',
  subtitle:
    'In a 30-minute session with the Kortix team, we’ll map one real workflow to an agent, its tools, and the approvals your team needs.',
  intakeTitle: 'Start with your email',
  intakeIntro: 'Tell us what you’d like to run, then choose a time that works for you.',
  intakeNote: 'You’ll see available times after you share your details.',
  example: 'From the Sales agent template',
  processTitle: 'What we’ll do together',
  step1Title: 'Pick one job',
  step1Body: 'Tell us what starts it, who does it today, and what good looks like.',
  step2Title: 'Map it to an agent',
  step2Body: 'Walk through the tools, data, and decisions the agent needs. Sample data is enough.',
  step3Title: 'Plan the first rollout',
  step3Body: 'Discuss what to test, where it should run, and when a person should review the work.',
  faqTitle: 'Before you book',
  faq1: 'Do we need to connect our tools first?',
  answer1:
    'No. Bring a description or a sanitized example. Don’t include credentials or sensitive data in the form.',
  faq2: 'Who should join?',
  answer2:
    'Bring the person who knows the workflow. If access or deployment is the main question, bring whoever owns those decisions.',
  faq3: 'Is this a generic product demo?',
  answer3:
    'No. We’ll focus on the workflow you share and discuss what it would take to run it with Kortix.',
  contact: 'Looking for support or another way to reach us?',
  contactLink: 'Contact Kortix',
} as const;

export function useWorkingSessionCopy() {
  const t = useTranslations('workingSession');
  return (key: keyof typeof workingSessionCopy) =>
    t.has?.(key) ? t(key) : workingSessionCopy[key];
}
