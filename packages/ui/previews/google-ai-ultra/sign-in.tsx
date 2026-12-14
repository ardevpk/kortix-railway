import React, { useReducer } from 'react';

import { Alert, AlertDescription, AlertTitle } from '../../src/primitives/alert';
import { Button } from '../../src/primitives/button';

export type SignInState = 'choose' | 'pending' | 'connected' | 'cancelled' | 'ineligible' | 'expired';
export type SignInAction = 'start' | 'approve' | 'cancel' | 'reject' | 'expire';

const transitions: Record<SignInState, Partial<Record<SignInAction, SignInState>>> = {
  choose: { start: 'pending' },
  pending: { approve: 'connected', cancel: 'cancelled', reject: 'ineligible' },
  connected: { expire: 'expired' },
  cancelled: { start: 'pending' },
  ineligible: { start: 'pending' },
  expired: { start: 'pending' },
};

export function nextSignInState(state: SignInState, action: SignInAction): SignInState {
  return transitions[state][action] ?? state;
}

const messages = {
  cancelled: { title: 'Sign-in cancelled', detail: 'No account was connected.' },
  ineligible: {
    title: 'This account isn’t eligible',
    detail: 'Choose the personal Google Account that holds your Google AI Ultra plan.',
  },
  expired: { title: 'Your connection expired', detail: 'Sign in again to continue using your plan.' },
} as const;

export function GoogleAiUltraSignInPreview() {
  const [state, dispatch] = useReducer(nextSignInState, 'choose');
  const issue = state === 'cancelled' || state === 'ineligible' || state === 'expired' ? messages[state] : null;

  return (
    <main className="mx-auto grid max-w-lg gap-5 px-5 py-10">
      <header className="grid gap-1">
        <p className="text-muted-foreground text-sm">Models → Providers</p>
        <h1 className="text-2xl font-semibold">Google AI Ultra plan</h1>
        <p className="text-muted-foreground text-sm">Preview only. No account is connected and no requests are sent to Google.</p>
      </header>
      <section aria-label="Subscription sign-in" className="grid gap-4 rounded-lg border p-4">
        {issue && (
          <Alert variant={state === 'ineligible' ? 'destructive' : 'default'}>
            <AlertTitle>{issue.title}</AlertTitle>
            <AlertDescription>{issue.detail}</AlertDescription>
          </Alert>
        )}
        {state === 'pending' ? (
          <>
            <div className="grid gap-1" role="status">
              <h2 className="text-sm font-medium">Continue in your browser</h2>
              <p className="text-muted-foreground text-sm">Choose the Google Account on your Ultra plan and approve access, then return to Kortix.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => dispatch('cancel')}>Cancel</Button>
              <Button type="button" variant="outline" onClick={() => dispatch('reject')}>Simulate ineligible account</Button>
              <Button type="button" onClick={() => dispatch('approve')}>Simulate approval</Button>
            </div>
          </>
        ) : state === 'connected' ? (
          <>
            <div className="grid gap-1" role="status">
              <h2 className="text-sm font-medium">Google AI Ultra plan connected (simulated)</h2>
              <p className="text-muted-foreground text-sm">After sign-in, eligible Gemini models would appear in the model picker.</p>
            </div>
            <div>
              <Button type="button" variant="outline" onClick={() => dispatch('expire')}>Simulate expiry</Button>
            </div>
          </>
        ) : (
          <div>
            <Button type="button" onClick={() => dispatch('start')}>
              {state === 'expired' ? 'Reconnect Google account' : 'Sign in with Google (AI Ultra)'}
            </Button>
          </div>
        )}
      </section>
    </main>
  );
}
