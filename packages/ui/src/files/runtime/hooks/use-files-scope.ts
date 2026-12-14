'use client';

import { useRuntimeStore } from '@kortix/sdk/react';
import { useSessionFilesScopeId } from '../../../internal/files/session-drive-files';

/**
 * The scope the workspace file queries are cached under (the `serverUrl` slot
 * of `fileContentKeys`, `binaryBlobKeys`, `fileListKeys`): the bound runtime,
 * else the session whose Workspace Volume the file client reads. With no
 * runtime bound, every session shared the empty scope, so one session's cached
 * bytes answered another's read of the same path.
 */
export function useFilesScope(): string {
  const serverUrl = useRuntimeStore((s) => s.getActiveServerUrl());
  const session = useSessionFilesScopeId();
  return serverUrl || (session ? `workspace-volume:${session}` : '');
}
