/**
 * A video of a session whose computer is parked: the box answers 503 until
 * woken, so a stream from it stayed pending (a spinner, no frame). When the
 * session's /workspace is its Workspace Volume, the stream is not used and the
 * Blob read plays the bytes from the volume; otherwise the stream waits for the
 * box as before.
 */
import { afterEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import type { MediaStreamResult } from '../../viewer/file-source';

let source: 'volume' | 'pending' | 'other' = 'volume';
mock.module('./use-server-health', () => ({ useServerHealth: () => ({ parked: true }), useCurrentProject: () => ({}) }));
let askedWhileRunning: boolean | undefined;
mock.module('../../../internal/files/session-workspace-volume', () => ({
  useWorkspaceVolumeSource: (_parked: boolean, opts?: { whileRunning?: boolean }) => {
    askedWhileRunning = opts?.whileRunning;
    return source;
  },
}));
const realSdkReact = await import('@kortix/sdk/react');
mock.module('@kortix/sdk/react', () => ({
  ...realSdkReact,
  useRuntimeStore: (pick: (s: { getActiveServerUrl: () => string }) => string) => pick({ getActiveServerUrl: () => 'http://api.test/v1/p/sbx-1/8000' }),
}));
const { useMediaStream } = await import('./use-media-stream');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReactTestRenderer | null = null;
afterEach(() => act(() => root?.unmount()));

function render(): MediaStreamResult | null {
  let seen: MediaStreamResult | null = null;
  function Probe() {
    seen = useMediaStream('/workspace/clips/demo.mp4');
    return null;
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  act(() => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  return seen;
}

test('parked, the volume holds /workspace: no stream from the box, the Blob read plays it', () => {
  source = 'volume';
  expect(render()).toMatchObject({ active: false, url: null });
  // Asked whatever `parked` says: a stop the page did not make leaves it false.
  expect(askedWhileRunning).toBe(true);
});

test('parked, no volume (or not known yet): the stream waits for the box as before', () => {
  source = 'other';
  expect(render()?.active).toBe(true);
  source = 'pending';
  expect(render()?.active).toBe(true);
});
