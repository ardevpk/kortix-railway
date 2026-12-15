import { afterAll, afterEach, expect, test } from 'bun:test';
import { act } from 'react';
import type { Root } from 'react-dom/client';
import { Window } from 'happy-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { permissionProbeKey, qk } from '@kortix/sdk/react';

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

// The server's verdict on the person, as the dialog reads it: the workspace's
// account, then `project.agent.write` for that user on the workspace.
function clientWithVerdict(allowed: boolean): QueryClient {
  const client = new QueryClient();
  client.setQueryData(qk.project.summary('ws_synthetic'), { account_id: 'acct_synthetic' });
  client.setQueryData(
    permissionProbeKey('acct_synthetic', 'user_synthetic', 'project.agent.write', {
      resourceType: 'project',
      resourceId: 'ws_synthetic',
    }),
    { allowed, reason: allowed ? 'role' : 'no_grant', action: 'project.agent.write' },
  );
  return client;
}

async function render(node: React.ReactElement, client = clientWithVerdict(false)): Promise<void> {
  const host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>));
}

const roleDialog = (role: 'member' | 'manager' | 'admin' | null) => (
  <WorkspaceRoleDialog
    workspaceId="ws_synthetic"
    target={role ? { userId: 'user_synthetic', label: 'Synthetic person', role } : null}
    onOpenChange={() => {}}
    viewerIsOwner={false}
    canGrantAdmin
  />
);

const line = (testId: string) => document.querySelector(`[data-testid="${testId}"]`)?.textContent;

async function pickRole(label: string): Promise<void> {
  await act(async () => document.getElementById('workspace-role')?.click());
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith(label));
  await act(async () => option?.click());
}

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
    await render(roleDialog(role));
    expect(line('workspace-role-agents')).toBe(expected);
  });
}

test('a Member whose custom role or group allows agents is not told they cannot create one', async () => {
  await render(roleDialog('member'), clientWithVerdict(true));
  expect(line('workspace-role-agents')).toBe('Can create agents through a custom role or group, not the Member role.');
});

test('a role picked and cancelled for one person does not carry over to the next', async () => {
  const client = clientWithVerdict(false);
  await render(roleDialog('member'), client);
  await pickRole('Manager');
  expect(line('workspace-role-agents')).toBe('Can create and change agents.');
  const cancel = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Cancel');
  await act(async () => cancel?.click());
  // The page closes the dialog, then opens it for the next Member.
  for (const role of [null, 'member'] as const) {
    await act(async () => root?.render(<QueryClientProvider client={client}>{roleDialog(role)}</QueryClientProvider>));
  }
  expect(line('workspace-role-agents')).toBe("Can't create agents. Choose Manager to allow it.");
});

test('changing a Manager to Member says other grants can keep agent rights', async () => {
  // The change removes only the Manager row; a custom role or group grant
  // stays, and the server cannot answer for the role not yet saved.
  await render(roleDialog('manager'));
  await pickRole('Member');
  expect(line('workspace-role-agents')).toBe(
    "The Member role can't create agents. A custom role or group can still allow it.",
  );
});
