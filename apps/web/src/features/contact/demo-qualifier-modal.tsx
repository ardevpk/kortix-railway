'use client';

import { useLocale, useTranslations } from '@/i18n/use-translations';
import Cal, { getCalApi } from '@calcom/embed-react';
import {
  ArrowRightIcon as ArrowRight,
  CalendarBlankIcon as CalendarBlank,
  CheckIcon as Check,
  EnvelopeIcon as Mail,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { cn } from '@kortix/ui';
import { Close } from '@kortix/ui/icons';
import { SolidCheckIcon } from '@kortix/ui/internal/icons/solid-check-icon';
import { KortixLogo } from '@kortix/ui/kortix-logo';

import { isWorkEmail } from '@/lib/personal-email';
import { track } from '@/lib/track';

import {
  Alert as BannerAlert,
  AlertDescription as BannerAlertDescription,
  AlertMedia as BannerAlertMedia,
  AlertTitle as BannerAlertTitle,
} from '@kortix/ui/alert';
import { Button } from '@kortix/ui/button';
import { Field, FieldGroup, FieldLabel } from '@kortix/ui/field';
import { Input, inputInvalidClasses } from '@kortix/ui/input';
import Loading from '@kortix/ui/loading';
import {
  Modal,
  ModalBody,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalHeader,
  ModalTitle,
} from '@kortix/ui/modal';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@kortix/ui/select';
import { Textarea } from '@kortix/ui/textarea';
import { errorToast } from '@kortix/ui/toast';
import Link from 'next/link';

import {
  formatBookedSlot,
  subscribeBookingSuccess,
  type CalBooking,
  type CalEventApi,
} from './demo-booking';
import { useWorkingSessionCopy } from './working-session-copy';

const CAL_FIELD_COMPANY_SIZE = 'Company_size';
const CAL_FIELD_COMPANY_NAME = 'Company_name';

const CONTACT_EMAIL = 'hey@kortix.ai';

type CompanySize = '1-10' | '11-50' | '51-200' | '201-1000' | '1000+';

const QUALIFYING_COMPANY_SIZES: { value: CompanySize; qualifies: boolean }[] = [
  { value: '11-50', qualifies: true },
  { value: '51-200', qualifies: true },
  { value: '201-1000', qualifies: true },
  { value: '1000+', qualifies: true },
];

const SMALL_COMPANY_SIZE = { value: '1-10' as const, qualifies: false };

const companySizesForEmail = (email: string) =>
  isWorkEmail(email) ? [SMALL_COMPANY_SIZE, ...QUALIFYING_COMPANY_SIZES] : QUALIFYING_COMPANY_SIZES;

const sizeQualifies = (s: CompanySize, email: string) =>
  companySizesForEmail(email).find((o) => o.value === s)?.qualifies ?? false;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The fields the form checks, in the order they appear (the first error takes focus). */
type FieldKey = 'name' | 'company' | 'email' | 'size' | 'goal';
const FIELD_ID: Record<FieldKey, string> = {
  name: 'dq-name',
  company: 'dq-company',
  email: 'dq-email',
  size: 'dq-size',
  goal: 'dq-goal',
};
type FieldErrors = Partial<Record<FieldKey, string>>;

// Ticket perforation: each half of the confirmation is cut by an 11px
// half-circle on both edges where the halves meet, so the overlay shows
// through the notches.
const notch = (y: '0' | '100%') =>
  [
    `radial-gradient(circle 11px at 0 ${y}, transparent 98%, #000) left / 51% 100% no-repeat`,
    `radial-gradient(circle 11px at 100% ${y}, transparent 98%, #000) right / 51% 100% no-repeat`,
  ].join(', ');
const TICKET_TOP = { mask: notch('100%') };
const TICKET_BOTTOM = { mask: notch('0') };

interface DemoQualifierModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  calLink: string;
  calNamespace: string;
  source?: string;
  title?: string;
  description?: string;
  defaultName?: string;
  defaultEmail?: string;
  /** Public working sessions always offer booking after saved intake. */
  workingSession?: boolean;
  onBookingSuccessful?: () => void;
}

/**
 * The demo's identity and progress, shown above every step so the modal reads
 * as one flow: the Kortix tile, the meeting name, the close button, and, while
 * the person is still booking, the two steps (Your details, Pick a time).
 */
function DemoHeader({ step, meetingTitle }: { step?: 0 | 1; meetingTitle?: string }) {
  const t = useTranslations('demoBooking');
  const steps = [t('stepDetails'), t('stepTime')];
  return (
    <div className="flex flex-col gap-5 px-6 pt-5">
      <div className="flex items-center gap-2.5">
        <span className="bg-background text-foreground ring-border flex size-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset">
          <KortixLogo variant="icon" size={14} />
        </span>
        <span className="text-foreground min-w-0 flex-1 truncate text-sm font-medium">
          {meetingTitle ?? t('meetingTitle')}
        </span>
        <ModalClose asChild>
          <Button variant="ghost" size="icon" className="-mr-2 shrink-0">
            <Close className="size-4 stroke-1" />
            <span className="sr-only">{t('close')}</span>
          </Button>
        </ModalClose>
      </div>
      {step !== undefined && (
        <ol className="grid grid-cols-2 gap-2">
          {steps.map((label, i) => (
            <li
              key={label}
              aria-current={i === step ? 'step' : undefined}
              className="flex min-w-0 flex-col gap-2"
            >
              <span
                aria-hidden
                className={cn('h-0.5 rounded-full', i <= step ? 'bg-foreground' : 'bg-border')}
              />
              <span
                className={cn(
                  'flex min-w-0 items-center gap-1.5 text-xs',
                  i <= step ? 'text-foreground font-medium' : 'text-muted-foreground',
                )}
              >
                {i < step ? (
                  <Check aria-hidden className="size-3.5 shrink-0" />
                ) : (
                  <span aria-hidden className="tabular-nums">
                    {i + 1}
                  </span>
                )}
                <span className="truncate">{label}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** One field's error line, read by the input through `aria-describedby`. */
function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-destructive text-xs text-pretty wrap-anywhere">
      {message}
    </p>
  );
}

export function DemoQualifierModal({
  open,
  onOpenChange,
  calLink,
  calNamespace,
  source = 'contact',
  title,
  description,
  defaultName = '',
  defaultEmail = '',
  workingSession = false,
  onBookingSuccessful,
}: DemoQualifierModalProps) {
  const tI18nHardcoded = useTranslations('hardcodedUi');
  const t = useTranslations('demoBooking');
  const locale = useLocale();
  const tWorking = useWorkingSessionCopy();
  const meetingTitle = workingSession ? tWorking('cta') : t('meetingTitle');
  const [step, setStep] = useState<'form' | 'cal' | 'booked' | 'received'>('form');
  const [booking, setBooking] = useState<CalBooking | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pendingRequest = useRef(false);
  const [submitError, setSubmitError] = useState(false);
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(defaultEmail);
  const [company, setCompany] = useState('');
  const [size, setSize] = useState<CompanySize | null>(null);
  const [goal, setGoal] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  const companySizes = useMemo(
    () =>
      workingSession
        ? [SMALL_COMPANY_SIZE, ...QUALIFYING_COMPANY_SIZES]
        : companySizesForEmail(email),
    [email, workingSession],
  );
  const slot = useMemo(() => booking && formatBookedSlot(booking, locale), [booking, locale]);

  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      // A working-session visitor may close the calendar and return without
      // writing the same lead again. A new email remounts this flow.
      if (!workingSession) {
        setStep('form');
        setBooking(null);
      }
      setErrors({});
      setSubmitError(false);
    }
  }

  const [prevDefaultName, setPrevDefaultName] = useState(defaultName);
  if (defaultName !== prevDefaultName) {
    setPrevDefaultName(defaultName);
    if (defaultName) setName((n) => n || defaultName);
  }
  const [prevDefaultEmail, setPrevDefaultEmail] = useState(defaultEmail);
  if (defaultEmail !== prevDefaultEmail) {
    setPrevDefaultEmail(defaultEmail);
    if (defaultEmail) setEmail((e) => e || defaultEmail);
  }

  useEffect(() => {
    // Don't load Cal.com or send booking contact details until intake is saved.
    if (!open || step !== 'cal') return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    void getCalApi({ namespace: calNamespace })
      .then((cal) => {
        if (cancelled) return;
        cal('ui', { hideEventTypeDetails: false, layout: 'month_view' });
        // A booking swaps the embed for our confirmation. The modal stays open
        // until the person closes it.
        unsubscribe = subscribeBookingSuccess(cal as unknown as CalEventApi, (b) => {
          setBooking(b);
          unsubscribe?.();
          unsubscribe = undefined;
          setStep('booked');
          track('demo_booked', { source, location: window.location.pathname });
          onBookingSuccessful?.();
        });
      })
      .catch(() => {
        /* The external calendar link stays available if the embed fails. */
      });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [open, step, calNamespace, onBookingSuccessful, source]);

  /** Clear one field's error as soon as the person edits that field. */
  const clearError = (key: FieldKey) =>
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });

  const submit = useCallback(async () => {
    if (pendingRequest.current) return;
    // Every problem shows at once, under its own field, and the first one
    // takes focus. The form sets `noValidate`, so the browser's own bubbles
    // never cover these.
    const found: FieldErrors = {};
    if (!name.trim()) found.name = t('errorName');
    if (!company.trim()) found.company = t('errorCompany');
    if (!EMAIL_RE.test(email.trim())) found.email = t('errorEmail');
    if (!size) found.size = t('errorSize');
    if (workingSession && !goal.trim()) found.goal = tWorking('errorGoal');
    setErrors(found);
    const first = (Object.keys(FIELD_ID) as FieldKey[]).find((k) => found[k]);
    if (first || !size) {
      if (first) document.getElementById(FIELD_ID[first])?.focus();
      return;
    }
    const qualified = workingSession || sizeQualifies(size, email);

    pendingRequest.current = true;
    setSubmitError(false);
    setSubmitting(true);
    try {
      const response = await fetch('/api/demo-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          company_name: company.trim(),
          company_size: size,
          goal: goal.trim(),
          qualified,
          source,
        }),
      });
      if (!response.ok || (await response.json()).persisted !== true) {
        throw new Error(`Demo request was not stored: ${response.status}`);
      }
      track('demo_requested', { source, qualified, location: window.location.pathname });
      setStep(qualified ? 'cal' : 'received');
    } catch {
      if (workingSession) setSubmitError(true);
      else errorToast(tI18nHardcoded.raw('i18nComplete.text5859e6efd762'));
    } finally {
      pendingRequest.current = false;
      setSubmitting(false);
    }
  }, [email, company, size, name, goal, source, t, tI18nHardcoded, tWorking, workingSession]);

  const calConfig: Record<string, string> = { layout: 'month_view' };
  if (name.trim()) calConfig.name = name.trim();
  if (email.trim()) calConfig.email = email.trim();
  // The working-session calendar needs only booking contact details. Keep the
  // workflow and company info in Sales rather than forwarding them to Cal.com.
  if (!workingSession) {
    if (company.trim()) calConfig[CAL_FIELD_COMPANY_NAME] = company.trim();
    if (size) calConfig[CAL_FIELD_COMPANY_SIZE] = size;
    if (goal.trim()) calConfig.notes = `Goal: ${goal.trim()}`;
  }

  /** The props that tie an input to its error line. */
  const invalidProps = (key: FieldKey) =>
    errors[key]
      ? { 'aria-invalid': true as const, 'aria-describedby': `${FIELD_ID[key]}-error` }
      : {};

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!workingSession || !pendingRequest.current) onOpenChange(next);
      }}
    >
      {step === 'cal' ? (
        <ModalContent
          showCloseButton={false}
          variant="base"
          className="gap-0 space-y-0 overflow-hidden p-0 lg:max-w-lg"
        >
          <ModalTitle className="sr-only">{meetingTitle}</ModalTitle>
          <ModalDescription className="sr-only">{t('stepTime')}</ModalDescription>
          <DemoHeader step={1} meetingTitle={meetingTitle} />
          {workingSession && (
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 pt-3 text-xs">
              <p role="status" className="text-muted-foreground">
                {tWorking('saved')}
              </p>
              <a
                href={`https://cal.com/${calLink}`}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-4"
              >
                {tWorking('openCalendar')}
              </a>
            </div>
          )}
          <div className="mt-4 min-h-0 flex-1 overflow-y-auto">
            <Cal
              namespace={calNamespace}
              calLink={calLink}
              style={{ width: '100%', height: 'min(640px, 70dvh)' }}
              config={calConfig}
            />
          </div>
        </ModalContent>
      ) : step === 'booked' ? (
        <ModalContent
          showCloseButton={false}
          variant="transparent"
          // A confirmation must not vanish on a stray click or a focus shift.
          // Only Done, the close button and Escape dismiss it.
          closeOnOutsideClick={false}
          className="gap-0 space-y-0 border-0 p-0 shadow-none drop-shadow-md lg:max-w-sm"
        >
          <div className="bg-background rounded-t-2xl pb-8" style={TICKET_TOP}>
            <div className="flex items-center justify-between pt-4 pr-3 pl-5">
              <div className="flex items-center gap-1.5">
                <SolidCheckIcon className="text-kortix-green size-4" />
                <ModalTitle className="text-foreground text-xs font-medium">
                  {t('bookedLabel')}
                </ModalTitle>
              </div>
              <ModalClose asChild>
                <Button variant="ghost" size="icon">
                  <Close className="size-4 stroke-1" />
                  <span className="sr-only">{t('close')}</span>
                </Button>
              </ModalClose>
            </div>

            <div className="flex items-center gap-4 px-5 pt-3">
              {slot && (
                <div className="bg-muted flex w-16 shrink-0 flex-col items-center justify-center rounded-lg py-2">
                  <span className="text-muted-foreground text-xs font-medium">{slot.month}</span>
                  <span className="text-foreground text-2xl font-semibold tracking-tight tabular-nums">
                    {slot.day}
                  </span>
                  <span className="text-muted-foreground text-xs">{slot.weekday}</span>
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-foreground truncate text-xl font-semibold">
                  {meetingTitle}
                </span>
                {slot && (
                  <span className="text-foreground pt-0.5 text-sm tabular-nums">
                    {slot.time} {slot.zone}
                  </span>
                )}
                {slot && (
                  <span className="text-muted-foreground text-xs">
                    {t('bookedMeta', { minutes: slot.minutes })}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="bg-background relative -mt-px rounded-b-2xl" style={TICKET_BOTTOM}>
            <div className="border-border absolute inset-x-4 top-0 border-t-2 border-dashed" />
            <div className="flex flex-col gap-4 px-5 pt-6 pb-5">
              <ModalDescription asChild>
                <div className="flex flex-col gap-0.5 text-xs">
                  <span className="text-foreground font-medium">
                    {t('inviteSent', { email: email.trim() })}
                  </span>
                  <span className="text-muted-foreground">{t('reschedule')}</span>
                </div>
              </ModalDescription>
              <div className="flex flex-col items-center gap-2">
                <ModalClose asChild>
                  <Button size="lg" className="w-full">
                    {t('done')}
                  </Button>
                </ModalClose>
                {booking?.uid && (
                  <Button asChild variant="link" className="text-xs">
                    <a
                      href={`https://cal.com/booking/${encodeURIComponent(booking.uid)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <CalendarBlank />
                      {t('addToCalendar')}
                    </a>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </ModalContent>
      ) : step === 'form' ? (
        <ModalContent
          showCloseButton={false}
          variant="base"
          className="gap-0 space-y-0 p-0 lg:h-auto lg:max-w-lg"
        >
          <form
            noValidate
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <DemoHeader step={0} meetingTitle={meetingTitle} />

            <ModalHeader className="gap-1.5 px-6 pt-6">
              <ModalTitle className="text-lg font-medium text-balance">
                {title ?? t('formTitle')}
              </ModalTitle>
              <ModalDescription className="text-pretty">
                {description ?? t('formDescription')}
              </ModalDescription>
            </ModalHeader>

            <ModalBody className="px-6 pt-6 pb-0">
              <FieldGroup className="gap-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field className="gap-1.5" data-invalid={errors.name ? true : undefined}>
                    <FieldLabel htmlFor={FIELD_ID.name}>
                      {tI18nHardcoded.raw('i18nComplete.textdcd1d5223f73')}
                    </FieldLabel>
                    <Input
                      autoFocus={workingSession}
                      id={FIELD_ID.name}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        clearError('name');
                      }}
                      placeholder={tI18nHardcoded.raw(
                        'autoFeaturesContactDemoQualifierModalJsxAttrPlaceholderYourName7a7a05ae',
                      )}
                      autoComplete="name"
                      maxLength={160}
                      required
                      {...invalidProps('name')}
                    />
                    <FieldError id={`${FIELD_ID.name}-error`} message={errors.name} />
                  </Field>
                  <Field className="gap-1.5" data-invalid={errors.company ? true : undefined}>
                    <FieldLabel htmlFor={FIELD_ID.company}>
                      {tI18nHardcoded.raw(
                        'autoFeaturesContactDemoQualifierModalJsxTextCompanyName04d8fd10',
                      )}
                    </FieldLabel>
                    <Input
                      id={FIELD_ID.company}
                      value={company}
                      onChange={(e) => {
                        setCompany(e.target.value);
                        clearError('company');
                      }}
                      placeholder={tI18nHardcoded.raw(
                        'autoFeaturesContactDemoQualifierModalJsxAttrPlaceholderAcmeInc4c41f6f1',
                      )}
                      autoComplete="organization"
                      maxLength={200}
                      required
                      {...invalidProps('company')}
                    />
                    <FieldError id={`${FIELD_ID.company}-error`} message={errors.company} />
                  </Field>
                </div>

                <Field className="gap-1.5" data-invalid={errors.email ? true : undefined}>
                  <FieldLabel htmlFor={FIELD_ID.email}>
                    {tI18nHardcoded.raw(
                      'autoFeaturesContactDemoQualifierModalJsxTextWorkEmailc15a71d1',
                    )}
                  </FieldLabel>
                  <Input
                    id={FIELD_ID.email}
                    type="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearError('email');
                      if (!workingSession && !isWorkEmail(e.target.value))
                        setSize((s) => (s === '1-10' ? null : s));
                    }}
                    placeholder={tI18nHardcoded.raw(
                      'autoFeaturesContactDemoQualifierModalJsxAttrPlaceholderYouCompanyee6aa000',
                    )}
                    autoComplete="email"
                    maxLength={254}
                    required
                    {...invalidProps('email')}
                  />
                  <FieldError id={`${FIELD_ID.email}-error`} message={errors.email} />
                </Field>

                <Field className="gap-1.5" data-invalid={errors.size ? true : undefined}>
                  <FieldLabel htmlFor={FIELD_ID.size}>
                    {tI18nHardcoded.raw(
                      'autoFeaturesContactDemoQualifierModalJsxTextCompanySizee13e1fef',
                    )}
                  </FieldLabel>
                  <Select
                    value={size ?? undefined}
                    onValueChange={(v) => {
                      setSize(v as CompanySize);
                      clearError('size');
                    }}
                  >
                    <SelectTrigger
                      id={FIELD_ID.size}
                      variant="outline"
                      // The trigger shows the same invalid border and halo as the inputs beside it.
                      className={cn('h-9 w-full px-3 font-medium', inputInvalidClasses)}
                      {...invalidProps('size')}
                    >
                      <SelectValue
                        placeholder={tI18nHardcoded.raw(
                          'autoFeaturesContactDemoQualifierModalJsxAttrPlaceholderSelectCompanya2ad2a30',
                        )}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {companySizes.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.value} {tI18nHardcoded.raw('i18nComplete.textc49de3d265fb')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError id={`${FIELD_ID.size}-error`} message={errors.size} />
                </Field>

                <Field className="gap-1.5">
                  <FieldLabel htmlFor="dq-goal" className="gap-1.5">
                    {workingSession
                      ? tWorking('goal')
                      : tI18nHardcoded.raw(
                          'autoFeaturesContactDemoQualifierModalJsxTextWhatDoYoud0acfddd',
                        )}
                    {!workingSession && (
                      <span className="text-muted-foreground font-normal">
                        {tI18nHardcoded.raw('i18nComplete.text0059798b7f70')}
                      </span>
                    )}
                  </FieldLabel>
                  <Textarea
                    id="dq-goal"
                    value={goal}
                    onChange={(e) => {
                      setGoal(e.target.value);
                      clearError('goal');
                    }}
                    placeholder={
                      workingSession
                        ? tWorking('goalPlaceholder')
                        : tI18nHardcoded.raw(
                            'autoFeaturesContactDemoQualifierModalJsxAttrPlaceholderEGcf1d0320',
                          )
                    }
                    rows={3}
                    maxLength={1000}
                    required={workingSession}
                    className="resize-none"
                    {...invalidProps('goal')}
                  />
                  <FieldError id={`${FIELD_ID.goal}-error`} message={errors.goal} />
                </Field>
              </FieldGroup>
            </ModalBody>

            <div className="flex flex-col gap-3 px-6 pt-6 pb-6">
              {submitError && (
                <p role="alert" className="text-destructive text-xs">
                  {tWorking('saveError')}
                </p>
              )}
              <Button
                type="submit"
                size="lg"
                disabled={submitting}
                aria-busy={submitting || undefined}
                className="group/cta w-full"
              >
                {submitting ? (
                  <>
                    <Loading />
                    {tI18nHardcoded.raw(
                      'autoFeaturesContactDemoQualifierModalJsxTextSendingb5b0a82a',
                    )}
                  </>
                ) : (
                  <>
                    {workingSession ? tWorking('submit') : t('seeTimes')}
                    <ArrowRight className="transition-transform duration-(--duration-fast) ease-out group-hover/cta:translate-x-0.5 motion-reduce:transition-none" />
                  </>
                )}
              </Button>
              {workingSession && (
                <p className="text-muted-foreground text-xs text-pretty">
                  {tWorking('privacyNote')}{' '}
                  <Link href="/legal?tab=privacy" className="underline underline-offset-4">
                    {tWorking('privacyLink')}
                  </Link>
                </p>
              )}
            </div>
          </form>
        </ModalContent>
      ) : (
        <ModalContent
          showCloseButton={false}
          variant="base"
          className="gap-0 space-y-0 p-0 lg:h-auto lg:max-w-lg"
        >
          <DemoHeader />

          <ModalHeader className="gap-1.5 px-6 pt-6">
            <ModalTitle className="text-lg font-medium text-balance">
              {tI18nHardcoded.raw(
                'autoFeaturesContactDemoQualifierModalJsxTextRequestReceivedab5bf6e1',
              )}
            </ModalTitle>
            <ModalDescription className="text-pretty">
              {tI18nHardcoded.raw('autoFeaturesContactDemoQualifierModalJsxTextThanksWeVeafd780cd')}
            </ModalDescription>
          </ModalHeader>

          <div className="space-y-4 px-6 pt-6">
            <BannerAlert variant="success">
              <BannerAlertMedia>
                <Check />
              </BannerAlertMedia>
              <BannerAlertTitle>
                {tI18nHardcoded.raw(
                  'autoFeaturesContactDemoQualifierModalJsxAttrTitleWeLle3d686d7',
                )}
              </BannerAlertTitle>
              <BannerAlertDescription>
                {tI18nHardcoded.raw(
                  'autoFeaturesContactDemoQualifierModalJsxTextKortixIsBuilt9d7721e7',
                )}
              </BannerAlertDescription>
            </BannerAlert>
            <p className="text-muted-foreground text-sm text-pretty">
              {tI18nHardcoded.raw('autoFeaturesContactDemoQualifierModalJsxTextSpinUpYour0b48cac5')}
            </p>
          </div>

          <div className="flex flex-col gap-2 px-6 pt-6 pb-6">
            <Button size="lg" onClick={() => onOpenChange(false)} className="w-full">
              {tI18nHardcoded.raw('i18nComplete.text11a6767d5674')}
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href={`mailto:${CONTACT_EMAIL}`}>
                <Mail />
                {tI18nHardcoded.raw('autoFeaturesContactDemoQualifierModalJsxTextEmailUs103301cb')}
              </Link>
            </Button>
          </div>
        </ModalContent>
      )}
    </Modal>
  );
}
