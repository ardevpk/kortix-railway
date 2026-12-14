import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterAll, expect, mock, test } from 'bun:test';
import { Window } from 'happy-dom';
import { act } from 'react';
import { create } from 'react-test-renderer';

/**
 * The session panel's file preview while the computer does not run and /workspace is its Workspace Volume:
 * an HTML page (the plain viewer branch) is rendered from the bytes it read, never from the stopped computer's
 * preview server. While it runs (or without a volume), the live preview server, as before. The viewer is
 * stubbed to see what it is handed.
 */
let source: 'volume' | 'pending' | 'other' = 'volume';
const realVolume = await import('../../../internal/files/session-workspace-volume');
mock.module('../../../internal/files/session-workspace-volume', () => ({ ...realVolume, useWorkspaceVolumeSource: () => source }));
const realHooks = await import('../../../files/runtime/hooks');
mock.module('../../../files/runtime/hooks', () => ({
  ...realHooks,
  useFileContent: () => ({ data: { type: 'text', content: '<h1>Volume page</h1>' }, isLoading: false, isError: false, error: null, dataUpdatedAt: 1 }),
}));
const handed: Array<{ bytesOnly?: boolean; content: string }> = [];
mock.module('../../../files/viewer/file-viewer', () => ({
  isSvg: () => false,
  FileViewer: (props: { bytesOnly?: boolean; content: string }) => {
    handed.push({ bytesOnly: props.bytesOnly, content: props.content });
    return null;
  },
}));
const { FilePreview } = await import('./file-preview');

const win = new Window();
const globals: Record<string, unknown> = { window: win, document: win.document, navigator: win.navigator, HTMLElement: win.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true };
const saved = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
afterAll(async () => {
  await win.happyDOM.abort();
  for (const [key, descriptor] of saved) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
});

async function open(state: typeof source) {
  source = state;
  handed.length = 0;
  let view: ReturnType<typeof create> | null = null;
  await act(async () => {
    view = create(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { enabled: false } } })}>
        <FilePreview path="/workspace/report/page.html" name="page.html" shareContext={{ projectId: 'p1', sessionId: 's1' }} onClose={() => {}} />
      </QueryClientProvider>,
    );
  });
  await act(async () => view?.unmount());
  return handed.at(-1);
}

test('an HTML page of a computer that does not run renders from the bytes it read', async () => {
  expect(await open('volume')).toEqual({ bytesOnly: true, content: '<h1>Volume page</h1>' });
});

test('while the computer runs (or without a volume), the preview server, as before', async () => {
  expect((await open('other'))?.bytesOnly).toBe(false);
});
