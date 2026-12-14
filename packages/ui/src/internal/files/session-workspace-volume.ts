'use client';

/**
 * The open session's /workspace files through its Workspace Volume, while its
 * computer does not run.
 *
 * Every box of a session mounts the session's Workspace Volume at /workspace
 * (`GET /projects/:p/sessions/:s/workspace-volume` names it). Through the box,
 * a read of a stopped computer answers 503 and a write wakes it. Through the
 * volume, neither needs the computer. So while the session's computer is
 * stopped, failed or never started, the workspace file client
 * (`runtime-files.ts`) reads and writes here, and while it runs, through the
 * box as before: the running box holds the live copy.
 *
 * A read uses the volume's state as of the last 5 s; a write asks again first.
 * A read the box answers "not ready" (the computer stopped since) asks again
 * and goes to the volume. A write the API refuses because the computer started
 * meanwhile (409 `workspace_volume_mounted`) goes through the box.
 */

import {
  ApiError,
  deleteWorkspaceVolumeFile,
  type FileNode,
  getWorkspaceVolume,
  listWorkspaceVolumeFiles,
  makeWorkspaceVolumeFolder,
  moveWorkspaceVolumeFile,
  readWorkspaceVolumeFile,
  toSandboxAbsolutePath,
  WORKSPACE_VOLUME_MOUNTED_CODE,
  writeWorkspaceVolumeFile,
} from '@kortix/sdk';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useSessionIds } from '../../providers/session-ids';
import { sessionFilesScope, typedDriveBlob } from './session-drive-files';

/** One session's volume, addressed. */
export interface SessionWorkspaceVolume {
  projectId: string;
  sessionId: string;
}

const MOUNT = '/workspace';

/** `filePath` as a /workspace path, or null for a path outside it (`/tmp`, `/drives`). */
export function workspaceVolumePath(filePath: string): string | null {
  const abs = toSandboxAbsolutePath(filePath.trim()).replace(/\/+$/, '') || '/';
  return abs === MOUNT || abs.startsWith(`${MOUNT}/`) ? abs : null;
}

/** No box runs: the volume holds the files. Any other answer (a box runs, an unknown state) keeps the box path. */
const offline = (box: unknown) => box === 'none' || box === 'stopped';

/** One session's Workspace Volume state, shared by the file client and the explorer: the state of the last 5 s. */
function workspaceVolumeQuery(projectId: string, sessionId: string) {
  return {
    queryKey: ['workspace-volume', projectId, sessionId] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => getWorkspaceVolume(projectId, sessionId, signal),
    staleTime: 5_000,
  };
}

/** The open session's volume, if it has one; null: the box path, as before. */
async function openVolume(fresh: boolean): Promise<(SessionWorkspaceVolume & { box: string; writable: boolean }) | null> {
  const scope = sessionFilesScope();
  if (!scope) return null;
  const { projectId, sessionId, queryClient } = scope;
  try {
    const volume = await queryClient.fetchQuery({ ...workspaceVolumeQuery(projectId, sessionId), ...(fresh ? { staleTime: 0 } : {}) });
    return { projectId, sessionId, box: volume.box, writable: volume.writable === true };
  } catch {
    // No volume (a session that keeps its files on its box) or no answer: the box path.
    return null;
  }
}

/**
 * Where the file panel of a parked computer reads the open session's
 * /workspace: `volume` when it is on its Workspace Volume (this file client
 * lists, reads and writes it there), `pending` while that is asked, `other`
 * otherwise (no session view, a session without a volume, a computer that
 * runs, no answer). The project's Git mirror is not what a volume session's
 * /workspace holds, so a panel reads it only on `other`. Asked again when
 * `parked` changes.
 */
export function useParkedWorkspaceSource(parked: boolean): 'volume' | 'pending' | 'other' {
  const { projectId, sessionId } = useSessionIds();
  const asks = parked && !!projectId && !!sessionId;
  const query = useQuery({ ...workspaceVolumeQuery(projectId ?? '', sessionId ?? ''), enabled: asks, retry: false });
  const { refetch } = query;
  useEffect(() => {
    if (asks) void refetch();
  }, [asks, refetch]);
  if (!asks) return 'other';
  if (query.isPending) return 'pending';
  return offline(query.data?.box) ? 'volume' : 'other';
}

/** The volume to read `filePath` from, or null: read through the box. `fresh` asks again instead of the state of the last 5 s. */
export async function volumeForRead(filePath: string, fresh = false): Promise<SessionWorkspaceVolume | null> {
  if (!workspaceVolumePath(filePath)) return null;
  const volume = await openVolume(fresh);
  return volume && offline(volume.box) ? volume : null;
}

/**
 * `owner`'s volume to read `filePath` from, or null: its computer runs, it has
 * no volume, or the path is outside /workspace. For a session other than the
 * open one (an embedded preview), asked on every read.
 */
export async function ownerVolumeForRead(owner: SessionWorkspaceVolume, filePath: string): Promise<SessionWorkspaceVolume | null> {
  if (!workspaceVolumePath(filePath)) return null;
  try {
    return offline((await getWorkspaceVolume(owner.projectId, owner.sessionId)).box) ? owner : null;
  } catch {
    return null;
  }
}

/** The volume to write `filePath` to, or null: write through the box. */
export async function volumeForWrite(filePath: string): Promise<SessionWorkspaceVolume | null> {
  if (!workspaceVolumePath(filePath)) return null;
  const volume = await openVolume(true);
  return volume?.writable ? volume : null;
}

/** True for the API's refusal of a volume write because the computer runs now. */
export function computerStarted(error: unknown): boolean {
  return error instanceof ApiError && error.code === WORKSPACE_VOLUME_MOUNTED_CODE;
}

/** True for a write refused because something is at the path already. */
export function pathTaken(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && !computerStarted(error);
}

export async function listVolumeFolder(v: SessionWorkspaceVolume, dirPath: string): Promise<FileNode[]> {
  const entries = await listWorkspaceVolumeFiles(v.projectId, v.sessionId, workspaceVolumePath(dirPath) ?? MOUNT);
  return entries.map((e) => ({ name: e.name, path: e.path, absolute: e.path, type: e.type, ignored: false }));
}

export async function readVolumeBlob(v: SessionWorkspaceVolume, filePath: string, signal?: AbortSignal): Promise<Blob> {
  return typedDriveBlob(await readWorkspaceVolumeFile(v.projectId, v.sessionId, filePath, signal), filePath);
}

export async function writeVolumeFile(v: SessionWorkspaceVolume, filePath: string, content: Blob, overwrite: boolean): Promise<{ path: string; size: number }> {
  const written = await writeWorkspaceVolumeFile(v.projectId, v.sessionId, workspaceVolumePath(filePath) ?? filePath, content, { overwrite });
  return { path: written.path, size: written.size };
}

/**
 * Upload as the box's upload does: never over an existing file. A name that
 * is taken gets a suffix before its extension (`notes-3f9a1c04.md`), and the
 * path the bytes landed at is returned.
 */
export async function uploadVolumeFile(v: SessionWorkspaceVolume, dirPath: string, name: string, content: Blob): Promise<{ path: string; size: number }> {
  const dir = workspaceVolumePath(dirPath) ?? MOUNT;
  for (let attempt = 0; ; attempt++) {
    const dot = name.lastIndexOf('.');
    const suffix = attempt === 0 ? '' : `-${Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')}`;
    const candidate = dot > 0 ? `${name.slice(0, dot)}${suffix}${name.slice(dot)}` : `${name}${suffix}`;
    try {
      return await writeVolumeFile(v, `${dir}/${candidate}`, content, false);
    } catch (error) {
      if (!pathTaken(error) || attempt >= 3) throw error;
    }
  }
}

export async function makeVolumeFolder(v: SessionWorkspaceVolume, dirPath: string): Promise<boolean> {
  await makeWorkspaceVolumeFolder(v.projectId, v.sessionId, dirPath);
  return true;
}

export async function moveVolumeFile(v: SessionWorkspaceVolume, from: string, to: string): Promise<boolean> {
  await moveWorkspaceVolumeFile(v.projectId, v.sessionId, from, to);
  return true;
}

export async function deleteVolumeFile(v: SessionWorkspaceVolume, filePath: string): Promise<boolean> {
  await deleteWorkspaceVolumeFile(v.projectId, v.sessionId, filePath);
  return true;
}
