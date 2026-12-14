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
import { blobToFileContent, sessionFilesScope, typedDriveBlob } from './session-drive-files';
import type { FileContent } from './types';

/** One session's volume, addressed. */
export interface SessionWorkspaceVolume {
  projectId: string;
  sessionId: string;
}

const MOUNT = '/workspace';

/** `filePath` as a /workspace path, or null for a path outside it (`/tmp`, `/drives`). */
function workspaceVolumePath(filePath: string): string | null {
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

/** How often a mounted file panel asks again whether the computer runs: a stop or start it did not make (the idle reaper, another tab) shows within this. */
const VOLUME_STATE_REFRESH_MS = 15_000;

/**
 * Where the open session's file panel reads /workspace: `volume` while its
 * computer does not run and /workspace is its Workspace Volume (this file
 * client lists, reads and writes it there, previews read its bytes), `pending`
 * while a parked computer's answer is out, `other` otherwise (no session view,
 * a session without a volume, a computer that runs, no answer). The project's
 * Git mirror is not what a volume session's /workspace holds, so a parked panel
 * reads it only on `other`. The volume's own answer decides, not only the
 * page's `parked`: a stop the page did not make leaves `parked` false, so a
 * file panel a person opened asks `whileRunning` too. A transcript card asks
 * only while parked: one more request per card is not worth it. Asked again
 * when `parked` changes and every {@link VOLUME_STATE_REFRESH_MS}.
 */
export function useWorkspaceVolumeSource(parked: boolean, opts: { whileRunning?: boolean } = {}): 'volume' | 'pending' | 'other' {
  const { projectId, sessionId } = useSessionIds();
  const asks = !!projectId && !!sessionId && (parked || opts.whileRunning === true);
  const query = useQuery({
    ...workspaceVolumeQuery(projectId ?? '', sessionId ?? ''),
    enabled: asks,
    retry: false,
    refetchInterval: VOLUME_STATE_REFRESH_MS,
  });
  const { refetch } = query;
  useEffect(() => {
    if (asks) void refetch();
  }, [asks, parked, refetch]);
  if (!asks) return 'other';
  if (offline(query.data?.box)) return 'volume';
  return parked && query.isPending ? 'pending' : 'other';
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

/**
 * Where a write of `filePath` goes, asked fresh: `box` while the computer runs
 * (or for a path outside /workspace, a session without a volume, no answer),
 * the volume while it takes writes, and `busy` while the computer does not run
 * and the volume does not take writes yet (its last writes are not merged, or
 * a `git` volume that a stopped box mounts). A write through the box then would
 * wake the computer; the caller refuses it instead ({@link WorkspaceVolumeBusyError}).
 */
export async function volumeForWrite(filePath: string): Promise<SessionWorkspaceVolume | 'box' | 'busy'> {
  if (!workspaceVolumePath(filePath)) return 'box';
  const volume = await openVolume(true);
  if (!volume || !offline(volume.box)) return 'box';
  return volume.writable ? volume : 'busy';
}

/** A write refused while the computer is stopped and its volume does not take writes yet: nothing changed and nothing woke. */
export class WorkspaceVolumeBusyError extends ApiError {
  constructor() {
    super('These files can’t be changed right now: the computer is stopped and its last changes are still being saved. Try again in a moment, or restart the session.', {
      status: 409,
      code: 'workspace_volume_busy',
    });
    this.name = 'WorkspaceVolumeBusyError';
  }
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
  return typedDriveBlob((await readWorkspaceVolumeFile(v.projectId, v.sessionId, filePath, signal)).blob, filePath);
}

/** A file's content as the viewer reads it, with the version it is: the `revision` a save names. */
export async function readVolumeContent(v: SessionWorkspaceVolume, filePath: string, signal?: AbortSignal): Promise<FileContent> {
  const { blob, version } = await readWorkspaceVolumeFile(v.projectId, v.sessionId, filePath, signal);
  const content = await blobToFileContent(typedDriveBlob(blob, filePath));
  return version ? { ...content, revision: version } : content;
}

/** Save over the exact path, only while the file is still at `revision`: a file changed since answers 409 `file_changed`. */
export async function saveVolumeFile(v: SessionWorkspaceVolume, filePath: string, content: Blob, revision?: string): Promise<{ path: string; size: number }> {
  const written = await writeWorkspaceVolumeFile(v.projectId, v.sessionId, workspaceVolumePath(filePath) ?? filePath, content, {
    overwrite: true,
    ...(revision ? { ifMatch: revision } : {}),
  });
  return { path: written.path, size: written.size };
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
