import { expect, test } from 'bun:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { GoogleAiUltraSignInPreview, nextSignInState } from './sign-in';

test('labels the preview and offers sign-in without a credential field or OAuth link', () => {
  const html = renderToStaticMarkup(<GoogleAiUltraSignInPreview />);
  expect(html).toContain('Preview only');
  expect(html).toContain('Sign in with Google (AI Ultra)');
  expect(html).not.toContain('<input');
  expect(html).not.toContain('href=');
});

test('only a pending request can become connected', () => {
  expect(nextSignInState('choose', 'approve')).toBe('choose');
  expect(nextSignInState('pending', 'approve')).toBe('connected');
});

test('cancellation and ineligible accounts cannot complete without a new attempt', () => {
  for (const [action, result] of [['cancel', 'cancelled'], ['reject', 'ineligible']] as const) {
    const state = nextSignInState('pending', action);
    expect(state).toBe(result);
    expect(nextSignInState(state, 'approve')).toBe(result);
    expect(nextSignInState(state, 'start')).toBe('pending');
  }
});

test('an expired connection has to reconnect before approval', () => {
  const state = nextSignInState('connected', 'expire');
  expect(state).toBe('expired');
  expect(nextSignInState(state, 'approve')).toBe('expired');
  expect(nextSignInState(state, 'start')).toBe('pending');
});
