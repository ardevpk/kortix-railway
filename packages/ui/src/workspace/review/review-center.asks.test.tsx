import { expect, test } from 'bun:test';
import { Window } from 'happy-dom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { IntlTestProvider } from '../../test-utils/intl';
import { TestUiHost } from '../../test-utils/ui-host';
import type { SessionAsk } from '@kortix/sdk';

const win = new Window();
Object.assign(globalThis, {
  window: win,
  document: win.document,
  navigator: win.navigator,
  MutationObserver: win.MutationObserver,
  KeyboardEvent: win.KeyboardEvent,
  MouseEvent: win.MouseEvent,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  ShadowRoot: win.ShadowRoot,
});
Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  value: true,
  configurable: true,
});
win.HTMLElement.prototype.getBoundingClientRect = () => new win.DOMRect(0, 0, 1200, 900);
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
  unobserve() {}
} as typeof ResizeObserver;
const { qk } = await import('@kortix/sdk/react');
const { QueryClient, QueryClientProvider } = await import('@tanstack/react-query');
const { renderToStaticMarkup } = await import('react-dom/server');
const { GrantRequestsSection } = await import('../../access/grant-requests/grant-requests-section');
const { ReviewCenter } = await import('./review-center');
const { MOCK_ITEMS } = await import('./mock-data');
const ask: SessionAsk = {
  id: 'question:synthetic',
  kind: 'question',
  session_id: 'synthetic-session',
  surface_session_id: 'synthetic-session',
  session_title: 'Test session',
  request_id: 'synthetic-request',
  title: 'Which report should I prepare?',
  asked_at: '2026-11-12T00:00:00Z',
  expires_at: null,
};

test('an open question appears in Needs you, and opening it puts its link in the URL', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const opened: string[] = [];
  const router = { push: (href: string) => void opened.push(href), replace() {}, prefetch() {}, back() {} };
  try {
    await act(async () =>
      root.render(
        <IntlTestProvider>
          <TestUiHost router={router}>
            <ReviewCenter
              initialItems={[]}
              sessionAsks={[ask]}
              needsYouDeck={() => <div>1 waits on you</div>}
            />
          </TestUiHost>
        </IntlTestProvider>,
      ),
    );
    const rows = host.querySelectorAll('[data-testid="review-ask-row"]');
    expect(rows.length).toBe(1);
    expect(rows[0]?.textContent).toContain(ask.title);
    expect(host.textContent?.includes('Nothing here')).toBe(false);
    await act(async () => (rows[0] as HTMLButtonElement).click());
    // The ask's Review link: the URL names it, so it can be copied and shared.
    expect(opened).toEqual([`/?${new URLSearchParams({ id: ask.id })}`]);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('open asks do not hide pagination for review items', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  let loaded = false;
  try {
    await act(async () =>
      root.render(
        <IntlTestProvider>
          <TestUiHost>
            <ReviewCenter
              initialItems={[]}
              sessionAsks={[ask]}
              loadMore={{
                onLoadMore: () => {
                  loaded = true;
                },
                isLoading: false,
                isError: false,
              }}
            />
          </TestUiHost>
        </IntlTestProvider>,
      ),
    );
    const loadMore = Array.from(host.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Load more'),
    );
    expect(!!loadMore).toBe(true);
    await act(async () => loadMore?.click());
    expect(loaded).toBe(true);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('Needs you lists questions and review items in one list, newest first', async () => {
  // An approval newer than most of the open questions: the questions must not
  // all render above it, or a long question queue buries the approval.
  const approval = MOCK_ITEMS.find((item) => item.kind === 'approval' && item.status === 'needs_you')!;
  // Minutes relative to the approval: one question is newer, two are older.
  const questions: SessionAsk[] = [
    ['newer', 30],
    ['older', -30],
    ['oldest', -90],
  ].map(([label, minutes]) => ({
    ...ask,
    id: `question:synthetic-${label}`,
    request_id: `synthetic-request-${label}`,
    title: `Question ${label}`,
    asked_at: new Date(Date.parse(approval.createdAt) + Number(minutes) * 60_000).toISOString(),
  }));
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <IntlTestProvider>
          <TestUiHost>
            <ReviewCenter initialItems={[approval]} // The deck's order: oldest first.
              sessionAsks={[...questions].reverse()}
              needsYouDeck={() => null} />
          </TestUiHost>
        </IntlTestProvider>,
      ),
    );
    const order = Array.from(host.querySelectorAll('[data-testid="review-ask-row"], li[data-idx]')).map((row) =>
      row.getAttribute('data-testid') === 'review-ask-row' ? row.textContent?.match(/Question (newer|older|oldest)/)?.[0] : 'approval',
    );
    expect(order).toEqual(['Question newer', 'approval', 'Question older', 'Question oldest']);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('the session filter counts questions without review items', async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <IntlTestProvider>
          <TestUiHost>
            <ReviewCenter initialItems={[]} sessionAsks={[ask]} />
          </TestUiHost>
        </IntlTestProvider>,
      ),
    );
    await act(async () =>
      (host.querySelector('button[aria-label="Filter"]') as HTMLButtonElement)?.click(),
    );
    const session = Array.from(document.querySelectorAll('[role="menuitem"]')).find(
      (item) => item.textContent?.trim() === 'Session',
    );
    expect(!!session).toBe(true);
    await act(async () => {
      session?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }),
      );
    });
    const options = Array.from(document.querySelectorAll('[role="menuitemradio"]'));
    expect(
      options.find((option) => option.textContent?.includes('All sessions'))?.textContent,
    ).toContain('1');
    expect(
      options.find((option) => option.textContent?.includes('Test session'))?.textContent,
    ).toContain('1');
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test("a person's access request, which no session carries, shows at the top of Needs you", async () => {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <IntlTestProvider>
          <TestUiHost>
            <ReviewCenter initialItems={[]} sessionAsks={[]} needsYouRequests={<div data-testid="access-requests">1 access request</div>} />
          </TestUiHost>
        </IntlTestProvider>,
      ),
    );
    expect(host.querySelector('[data-testid="access-requests"]')?.textContent).toBe('1 access request');
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('in the swipe view, a link to an ask that is gone opens the questions stack, not a review card', async () => {
  const approval = MOCK_ITEMS.find((item) => item.kind === 'approval' && item.status === 'needs_you')!;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <IntlTestProvider>
            <TestUiHost searchParams={new URLSearchParams({ id: 'question:already-answered' }).toString()}>
              <ReviewCenter
                initialItems={[approval]}
                sessionAsks={[]}
                deckEnabled
                defaultView="cards"
                needsYouDeck={({ paused }) => <div data-testid="asks-deck">{paused ? 'paused' : 'shown'}</div>}
              />
            </TestUiHost>
          </IntlTestProvider>
        </QueryClientProvider>,
      ),
    );
    // The asks deck itself says the linked ask is no longer open (ask-deck.test.tsx).
    expect(host.querySelector('[data-testid="asks-deck"]')?.textContent).toBe('shown');
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('in the swipe view, a new ask link opens the questions stack over an earlier pick of Reviews, and keeps it once answered', async () => {
  const approval = MOCK_ITEMS.find((item) => item.kind === 'approval' && item.status === 'needs_you')!;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const render = (searchParams: string) =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <IntlTestProvider>
          <TestUiHost searchParams={searchParams}>
            <ReviewCenter
              initialItems={[approval]}
              sessionAsks={[ask]}
              deckEnabled
              defaultView="cards"
              needsYouDeck={({ paused }) => <div data-testid="asks-deck">{paused ? 'paused' : 'shown'}</div>}
            />
          </TestUiHost>
        </IntlTestProvider>
      </QueryClientProvider>,
    );
  const pick = (label: string) => {
    const tab = [...host.querySelectorAll('[role="tab"]')].find((node) => node.textContent?.includes(label));
    if (!tab) throw new Error(`Missing tab ${label}`);
    // Tabs activate on mousedown.
    tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
  };
  const deck = () => host.querySelector('[data-testid="asks-deck"]')?.textContent;
  try {
    await act(async () => render(''));
    await act(async () => pick('Questions'));
    expect(deck()).toBe('shown');
    await act(async () => pick('Reviews'));
    expect(deck()).toBe('paused');
    await act(async () => render(new URLSearchParams({ id: ask.id }).toString()));
    expect(deck()).toBe('shown');
    // The linked question answered: its link clears, the questions stay on show.
    await act(async () => render(''));
    expect(deck()).toBe('shown');
    // The viewer can still switch away.
    await act(async () => pick('Reviews'));
    expect(deck()).toBe('paused');
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

test('an ask link opened from Waiting or Done goes back to Needs you, where its deck is', async () => {
  const approval = MOCK_ITEMS.find((item) => item.kind === 'approval' && item.status === 'needs_you')!;
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  // The connected page owns the segment (a server filter), as here.
  function Page({ searchParams }: { searchParams: string }) {
    const [segment, setSegment] = React.useState<'needs_you' | 'waiting' | 'done'>('needs_you');
    return (
      <TestUiHost searchParams={searchParams}>
        <ReviewCenter
          initialItems={[approval]}
          sessionAsks={[ask]}
          segment={segment}
          onSegmentChange={setSegment}
          needsYouDeck={() => <div data-testid="asks-deck">shown</div>}
        />
      </TestUiHost>
    );
  }
  const render = (searchParams: string) =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <IntlTestProvider>
          <Page searchParams={searchParams} />
        </IntlTestProvider>
      </QueryClientProvider>,
    );
  const pick = (label: string) => {
    const tab = [...host.querySelectorAll('[role="tab"]')].find((node) => node.textContent?.startsWith(label));
    if (!tab) throw new Error(`Missing tab ${label}`);
    // Tabs activate on mousedown.
    tab.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }));
  };
  const deck = () => host.querySelector('[data-testid="asks-deck"]')?.textContent;
  const segment = () => host.querySelector('[role="tab"][aria-selected="true"]')?.textContent;
  try {
    await act(async () => render(''));
    expect(deck()).toBe('shown');
    for (const [away, id] of [['Done', ask.id], ['Waiting', 'question:synthetic-answered']]) {
      await act(async () => pick(away));
      expect(deck()).toBeUndefined();
      // A new ask link, in the same page.
      await act(async () => render(new URLSearchParams({ id }).toString()));
      expect(segment()).toStartWith('Needs you');
      expect(deck()).toBe('shown');
    }
    // The viewer can still leave Needs you while the link stays.
    await act(async () => pick('Done'));
    expect(segment()).toStartWith('Done');
    expect(deck()).toBeUndefined();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

function renderRequests(viewerId: string) {
  const client = new QueryClient();
  client.setQueryData(qk.project.grantRequests('workspace'), {
    requests: [{
      request_id: 'request',
      requester_type: 'user',
      requester_user_id: 'alice',
      resource_type: 'app',
      resource_id: 'sales',
      status: 'open',
      asked_at: new Date().toISOString(),
      session_id: null,
    }],
  });
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <IntlTestProvider>
        <TestUiHost viewerId={viewerId}>
          <GrantRequestsSection workspaceId="workspace" sessionlessOnly />
        </TestUiHost>
      </IntlTestProvider>
    </QueryClientProvider>,
  );
}

test('Review shows the requester a waiting status and a different reviewer the decision controls', () => {
  const own = renderRequests('alice');
  expect(own).toContain('You · App sales');
  expect(own).toContain('Waiting for a decision');
  expect(own).not.toContain('<button');
  const other = renderRequests('bob');
  expect(other).toContain('Approve');
  expect(other).toContain('Deny');
});
