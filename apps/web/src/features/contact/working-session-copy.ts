import { useTranslations } from '@/i18n/use-translations';

export const WORKING_SESSION_PATH = '/working-session';

export const workingSessionCopy = {
  cta: 'Book a working session',
  solutions: 'Solutions',
  email: 'Work email',
  continue: 'Continue',
  errorEmail: 'Enter a valid email address.',
  formTitle: 'Tell us about the workflow',
  formDescription: 'Share the process you want to improve. We’ll use it to tailor your session.',
  goal: 'What would you like an agent to do?',
  goalPlaceholder:
    'For example: flag invoice discrepancies and route them to finance for approval.',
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
  title: 'Put AI agents to work.',
  titleMuted: 'Keep your team in control.',
  subtitle:
    'Bring a workflow your team runs today. We’ll show where agents can take over, where your people sign off, and what it takes to roll out on Kortix.',
  intakeTitle: 'Start with your email',
  intakeIntro: 'Share a few details so we can tailor your session, then choose a time.',
  intakeNote: 'A few short questions, then pick a 30-minute slot with the Kortix team.',
  exampleLabel: 'Example workflow',
  sampleData: 'Illustrative data',
  exampleWorkflow: 'Invoice exception',
  exampleMatched: 'Matched the invoice to the purchase order and delivery receipt.',
  exampleVariance: 'Found a $1,340 difference between the invoice and the purchase order.',
  exampleApproval: 'Waiting for approval',
  examplePaused: 'Payment paused for Finance.',
  exampleRule: 'The agent gathered the evidence. Finance decides whether the payment goes ahead.',
  exampleAudit: 'Logged: invoice matched, discrepancy found, approval requested.',
  proofAccess: 'SAML SSO and SCIM',
  proofApprovals: 'Human approvals',
  proofAudit: 'Audit trail',
  proofDeployment: 'Cloud, VPC or on-prem',
  processTitle: 'What we’ll cover in 30 minutes',
  processIntro:
    'Start with the work. Leave with a clear picture of what to pilot and what your team needs to sign off.',
  step1Title: 'Start with your workflow',
  step1Body: 'What triggers it, who owns it, and where the manual work piles up.',
  step2Title: 'Trace what the agent would do',
  step2Body:
    'Which systems it reads or updates, what decisions it can make, and when it stops for a person.',
  step3Title: 'Cover the questions IT will ask',
  step3Body:
    'Review identity, permissions, the audit trail, and whether to run in Kortix Cloud or your own environment.',
  step4Title: 'Define a pilot',
  step4Body:
    'Pick the first workflow, who owns it, and what you’d need to see before rolling it out.',
  faqTitle: 'Before the session',
  faq1: 'Do we need to connect our tools first?',
  answer1:
    'No. Bring a description or a sanitized example. Don’t include credentials or sensitive data in the form.',
  faq2: 'Who should join?',
  answer2:
    'Bring the person who knows the workflow. If access or deployment is the main question, bring whoever owns those decisions.',
  faq3: 'Can we discuss deployment or pricing?',
  answer3: 'Yes. Tell us what matters to your team and we’ll make time for it in the session.',
  contact: 'Need support instead?',
  contactLink: 'Contact Kortix',
} as const;

export function useWorkingSessionCopy() {
  const t = useTranslations('workingSession');
  return (key: keyof typeof workingSessionCopy) =>
    t.has?.(key) ? t(key) : workingSessionCopy[key];
}
