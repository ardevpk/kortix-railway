import { afterAll, afterEach, expect, test } from 'bun:test';
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

// KRTX-5776: before submitting, an admin reads whether the picked role can
// create agents, in the invite and in the role change.
const win = new Window();
const previous = new Map<string, PropertyDescriptor | undefined>();
for (const key of ['window', 'document', 'navigator', 'getComputedStyle', 'HTMLElement', 'HTMLInputElement', 'Node', 'NodeFilter', 'MutationObserver', 'Event', 'CustomEvent', 'FocusEvent', 'KeyboardEvent', 'MouseEvent', 'PointerEvent', 'IS_REACT_ACT_ENVIRONMENT']) {
  previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  Object.defineProperty(globalThis, key, {
    configurable: true,
    writable: true,
    value: key === 'window' ? win : key === 'IS_REACT_ACT_ENVIRONMENT' ? true : key === 'getComputedStyle' ? win.getComputedStyle.bind(win) : Reflect.get(win, key),
  });
}
const { createRoot } = await import('react-dom/client');
const { InvitePeopleDialog } = await import('./invite-people-dialog');
const { WorkspaceRoleDialog } = await import('./workspace-role-dialog');

let root: Root | undefined;
afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.innerHTML = '';
});
afterAll(() => {
  for (const [key, descriptor] of previous) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
  void win.happyDOM.close();
});

async function render(node: React.ReactElement): Promise<void> {
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>));
}

const line = (testId: string) => document.querySelector(`[data-testid="${testId}"]`)?.textContent;

test('an invite as Member says the person cannot create agents and which role can', async () => {
  await render(<InvitePeopleDialog workspaceId="ws_synthetic" workspaceName="Synthetic" open onOpenChange={() => {}} canGrantAdmin />);
  expect(line('invite-role-agents')).toBe("Can't create agents. Choose Manager to allow it.");
});

for (const [role, expected] of [
  ['member', "Can't create agents. Choose Manager to allow it."],
  ['manager', 'Can create and change agents.'],
  ['admin', 'Can create and change agents.'],
] as const) {
  test(`changing a role shows what ${role} may do with agents`, async () => {
    await render(
      <WorkspaceRoleDialog
        workspaceId="ws_synthetic"
        target={{ userId: 'user_synthetic', label: 'Synthetic person', role }}
        onOpenChange={() => {}}
        viewerIsOwner={false}
        canGrantAdmin
      />,
    );
    expect(line('workspace-role-agents')).toBe(expected);
  });
}
