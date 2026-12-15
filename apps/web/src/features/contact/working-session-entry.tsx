'use client';

import { Field, FieldLabel } from '@kortix/ui/field';
import { Input } from '@kortix/ui/input';
import { ArrowRightIcon } from '@phosphor-icons/react';
import { useId, useRef, useState, useSyncExternalStore } from 'react';

import { MarketingButton } from '@/features/marketing/kit/marketing-button';
import { track } from '@/lib/track';

import { EMAIL_RE } from './demo-booking';
import { DemoQualifierModal } from './demo-qualifier-modal';
import { useWorkingSessionCopy } from './working-session-copy';

// A server-rendered form has no submit handler until hydration. Do not let
// an early Enter or click turn the email field into a native navigation.
const subscribeToHydration = () => () => {};

/** Email is kept in memory only. Only the completed intake reaches Sales. */
export function WorkingSessionEntry({ source }: { source: 'landing-hero' | 'working-session' }) {
  const t = useWorkingSessionCopy();
  const isBookingPage = source === 'working-session';
  const id = useId();
  const emailInput = useRef<HTMLInputElement>(null);
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const [email, setEmail] = useState('');
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [intakeEmail, setIntakeEmail] = useState('');

  return (
    <>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const input = emailInput.current;
          if (!input) return;
          if (!input.validity.valid || !EMAIL_RE.test(email.trim())) {
            setError(true);
            input.focus();
            return;
          }
          setIntakeEmail(email.trim());
          setOpen(true);
          track('demo_opened', { source, location: window.location.pathname });
        }}
      >
        <Field className="min-w-0 gap-2" data-invalid={error || undefined}>
          <FieldLabel htmlFor={id}>{t('email')}</FieldLabel>
          <div className="flex flex-wrap gap-2.5">
            <Input
              id={id}
              ref={emailInput}
              type="email"
              autoComplete="email"
              placeholder={isBookingPage ? 'you@company.com' : 'you@example.com'}
              maxLength={254}
              required
              value={email}
              onChange={(event) => {
                setEmail(event.currentTarget.value);
                setError(false);
              }}
              className={
                isBookingPage
                  ? 'bg-card h-12 w-full min-w-0 text-base sm:w-auto sm:max-w-72 sm:flex-1'
                  : 'h-10 w-full sm:w-56'
              }
              aria-invalid={error || undefined}
              aria-describedby={error ? `${id}-error` : undefined}
            />
            <MarketingButton
              type="submit"
              disabled={!hydrated}
              size={isBookingPage ? 'lg' : 'md'}
              className="w-full sm:w-auto"
            >
              {t('cta')}
              <ArrowRightIcon aria-hidden />
            </MarketingButton>
          </div>
          {error && (
            <p id={`${id}-error`} className="text-destructive text-xs">
              {t('errorEmail')}
            </p>
          )}
        </Field>
      </form>
      {intakeEmail && (
        <DemoQualifierModal
          key={intakeEmail}
          open={open}
          onOpenChange={setOpen}
          calNamespace={`working-session-${source}`}
          source={source}
          defaultEmail={intakeEmail}
        />
      )}
    </>
  );
}
