/**
 * The workspace file queries are cached under the bound runtime, else under the
 * session whose Workspace Volume the file client reads. With no runtime bound,
 * every session shared one empty scope, and opening session B showed session A's
 * cached bytes for the same path without reading B.
 */
import { afterEach, expect, mock, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

const reads: string[] = [];
const realSdkReact = await import('@kortix/sdk/react');
mock.module('@kortix/sdk/react', () => ({
  ...realSdkReact,
  useRuntimeStore: (pick: (s: { getActiveServerUrl: () => string }) => string) => pick({ getActiveServerUrl: () => '' }),
}));
const { sessionFilesScope, setSessionDriveFilesScope } = await import('../../../internal/files/session-drive-files');
mock.module('../../../internal/files/runtime-files', () => ({
  readFile: async (path: string) => {
    const session = sessionFilesScope()?.sessionId ?? '-';
    reads.push(`${session} ${path}`);
    return { type: 'text', content: `bytes of ${session}` };
  },
}));
const { useFileContent } = await import('./use-file-content');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReactTestRenderer | null = null;
afterEach(() => act(() => root?.unmount()));

test('no runtime bound: switching from session A to B reads B, never answers with A’s cached bytes', async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const seen: Array<string | undefined> = [];
  function Probe() {
    const { data } = useFileContent('/workspace/notes.md');
    seen.push(data?.content);
    return null;
  }
  let undo = setSessionDriveFilesScope({ projectId: 'p1', sessionId: 'A', queryClient });
  await act(async () => {
    root = create(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
  undo();
  undo = setSessionDriveFilesScope({ projectId: 'p1', sessionId: 'B', queryClient });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
  undo();
  expect(reads).toEqual(['A /workspace/notes.md', 'B /workspace/notes.md']);
  expect(seen.filter(Boolean).at(-1)).toBe('bytes of B');
});
