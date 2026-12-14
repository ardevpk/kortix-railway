/**
 * A session's Workspace Volume as files: the Platinum volume `kws-<session_id>`
 * that every box of the session mounts at /workspace
 * (platform/services/workspace-volume.ts), read and written through the
 * Platinum volumes API instead of through a box.
 *
 * Reads never need a box: a session whose box never started, is stopped, or
 * failed to boot still lists, previews and downloads its files. A box saves
 * its writes to the volume when it stops (measured on Platinum, 2026-12-14:
 * a file the box wrote just before the stop read back at once).
 *
 * While a box runs, every read is from the volume too. A running box's writes
 * reach the volume only when it commits, so a read first commits them
 * (`POST /v1/volumes/:v/commit`, measured 345-461 ms; a file the box wrote a
 * moment before answered 404 without it and 200 after it, 5 of 5). Reads that
 * start together share one commit (a list and the previews it opens); a read
 * never joins a commit that started before it, so it sees the box's newest
 * writes (a reuse window served a box edit made just before the read stale).
 *
 * Writes stay with the running box, its one live copy: a write is refused with 409
 * `workspace_volume_mounted` unless all of these hold:
 * - no box of the session is starting or running (`session_sandboxes`);
 * - Platinum counts no live mount of the volume;
 * - the volume syncs in `drive` mode, or no box mounts it at all. A box that
 *   mounts a `git` volume is its one writer and does not take a write the API
 *   made after its mount; a `drive` volume does (measured on Platinum,
 *   2026-12-14: a file written, one edited, one renamed and a folder made
 *   while the box was stopped all showed in the resumed box, and stayed);
 * - every write of a box is in the volume: no mount holds unsaved writes, and
 *   each mount's newest commit landed. A box commits its working copy as a
 *   `side` commit on the one before (`base_id`); the merge job lands a mount's
 *   newest one on the head, leaves the older ones it supersedes, and never
 *   merges one that changes nothing (a stop after no change), whose base then
 *   holds the box's writes. A commit whose files equal the head's at the
 *   time it was made landed too: a box that caught up with the API's writes
 *   commits them back, and nothing merges (measured: an empty diff from the
 *   head, no merge, an empty queue). Later API writes move the head past it.
 *   The last one merges about a second after the stop (measured: the mount
 *   parked at 1.9 s, the merge landed at 2.5 s); a write in that window made
 *   Platinum keep both versions, the box's as a `(conflict …)` copy.
 */
import { sessionSandboxes } from '@kortix/db';
import { eq } from 'drizzle-orm';

import {
  commitVolume,
  DriveStorageError,
  type DriveVolume,
  getDriveVolume,
  listVolumeCommits,
  listVolumeFiles,
  listVolumeMounts,
  type VolumeCommit,
  type VolumeMount,
  volumeChangesBetween,
  makeVolumeFolder,
  moveVolumeFile,
  readVolumeFile,
  removeVolumeFile,
  writeVolumeFile,
} from '../../drives/volumes';
import { recordedWorkspaceVolume, WORKSPACE_VOLUME_MOUNT, type WorkspaceVolume } from '../../platform/services/workspace-volume';
import { db } from '../../shared/db';
import { assertUploadName, assertUploadType, UPLOAD_SNIFF_BYTES } from '../../shared/upload-type-policy';
import { PROVIDER_REMOVED_KEY } from '../reaping/archived-box-removal';

/**
 * The session's box, as far as its Workspace Volume is concerned.
 * `none`: no box ever started, or Platinum removed the last one.
 * `stopped`: a box exists and is not running (stopped, or failed).
 * `running`: a box is starting or running.
 */
type WorkspaceBoxState = 'none' | 'stopped' | 'running';

interface WorkspaceVolumeView {
  /** The Platinum volume, `kws-<session_id>`. */
  name: string;
  /** Its Platinum region; null = the home region. */
  region: string | null;
  /** Where every box of the session mounts it. */
  mount: typeof WORKSPACE_VOLUME_MOUNT;
  box: WorkspaceBoxState;
  /** True when a write goes to the volume now; false: write through the box. */
  writable: boolean;
}

/** A refusal the routes answer with: status, stable code, sentence. */
export class WorkspaceVolumeFilesError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkspaceVolumeFilesError';
  }
}

const WORKSPACE_VOLUME_MOUNTED_MESSAGE =
  'This session’s computer has its workspace open. Change its files through the computer while it runs.';

/** The box state of one `session_sandboxes` row (none for no row). */
function workspaceBoxState(row: { status: string; metadata: Record<string, unknown> | null } | undefined): WorkspaceBoxState {
  if (!row) return 'none';
  if (row.status === 'provisioning' || row.status === 'active') return 'running';
  // An archived box mounts the volume until Platinum confirms it removed.
  if (row.status === 'archived' && row.metadata?.[PROVIDER_REMOVED_KEY]) return 'none';
  return 'stopped';
}

/**
 * Newest commits read to tell whether a mount's newest commit is merged. A
 * merge is newer than the commit it merges, so a commit older than these was
 * merged long ago.
 */
const RECENT_COMMITS = 20;

/**
 * Whether a write may go to the volume (the header's conditions), from the box
 * state, the volume, its mounts and its newest commits (box commits included).
 * Answers `true`, `false`, or the newest commits that did not land, each with
 * the head commit of its time (the newest on the head made before it), whose
 * files the caller compares ({@link sameFiles}) to decide.
 */
function workspaceVolumeWritable(
  box: WorkspaceBoxState,
  info: { sync_mode?: string; live_mounts?: number },
  mounts: Pick<VolumeMount, 'unsaved' | 'lastCommitId'>[],
  recent: Pick<VolumeCommit, 'id' | 'on_head' | 'merged_from' | 'base_id' | 'stats' | 'created_at'>[],
): boolean | Array<{ commit: string; headThen: string | null }> {
  if (box === 'running' || (info.live_mounts ?? 0) > 0) return false;
  if (box !== 'none' && info.sync_mode !== 'drive') return false;
  if (mounts.some((m) => m.unsaved)) return false;
  const byId = new Map(recent.map((c) => [c.id, c]));
  const merged = new Set(recent.flatMap((c) => (c.on_head ? [c.id, ...(c.merged_from ?? [])] : [])));
  /** The commit whose files hold the mount's writes and did not land on the head, or null when they did. */
  const unlanded = (id: string | null | undefined): string | null => {
    for (let hops = 0; id && hops <= recent.length; hops++) {
      const commit = byId.get(id);
      if (!commit || merged.has(id)) return null;
      if ((commit.stats?.changed_paths ?? 1) + (commit.stats?.deleted_paths ?? 1) > 0) return id;
      id = commit.base_id;
    }
    return id ?? null;
  };
  const pending = mounts.map((m) => unlanded(m.lastCommitId)).filter((id): id is string => id !== null);
  if (pending.length === 0) return true;
  /** The head when `id` was made: the newest commit on the head made before it, among `recent`. */
  const headThen = (id: string): string | null => {
    const made = byId.get(id)?.created_at ?? '';
    const before = recent.filter((c) => c.on_head && c.created_at <= made).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    return before[0]?.id ?? null;
  };
  return pending.map((commit) => ({ commit, headThen: headThen(commit) }));
}

/** True when two commits hold the same files: nothing between them. */
async function sameFiles(at: DriveVolume, from: string | null, to: string): Promise<boolean> {
  if (!from) return false;
  for await (const _change of volumeChangesBetween(at, from, to, { signal: AbortSignal.timeout(15_000), maxPages: 1 })) return false;
  return true;
}

async function readBoxState(sessionId: string): Promise<WorkspaceBoxState> {
  const [row] = await db
    .select({ status: sessionSandboxes.status, metadata: sessionSandboxes.metadata })
    .from(sessionSandboxes)
    .where(eq(sessionSandboxes.sessionId, sessionId))
    .limit(1);
  return workspaceBoxState(row);
}

/** The volume a session records, or a 404 refusal for a session without one (a box-disk or My Kortix session). */
function volumeOf(sessionId: string, sessionMetadata: unknown): WorkspaceVolume {
  const volume = recordedWorkspaceVolume(sessionId, sessionMetadata);
  if (!volume) throw new WorkspaceVolumeFilesError(404, 'no_workspace_volume', 'This session keeps its files on its computer, not on a workspace volume.');
  return volume;
}

type CommitSlot = { startedAt: number; running: Promise<void>; next?: Promise<void> };
// replica-local: per volume, the commit in flight (and when it started) and the
// one queued after it, so reads that overlap on this process share commits;
// another process commits for its own reads.
const commits = new Map<string, CommitSlot>();

/** Start a commit of the volume; it is the one in flight until it settles. */
function startCommit(volume: WorkspaceVolume): Promise<void> {
  const slot: CommitSlot = { startedAt: performance.now(), running: commitVolume(storage(volume)) };
  commits.set(volume.name, slot);
  const clear = () => {
    if (commits.get(volume.name) === slot) commits.delete(volume.name);
  };
  slot.running.then(clear, clear);
  return slot.running;
}

/**
 * Commit a running box's writes so a read sees them. The read waits for a
 * commit that started after its request arrived (`requestedAt`, a
 * `performance.now()` time): reads that arrive together share one, and a read
 * that finds an older commit in flight (it may predate the box's newest write)
 * joins the one queued after it, which every such read shares. A commit that
 * fails fails the read with its refusal (a 503): the volume's older snapshot
 * is never answered as the current files.
 */
async function freshen(sessionId: string, volume: WorkspaceVolume, requestedAt: number): Promise<void> {
  if ((await readBoxState(sessionId)) !== 'running') return;
  const slot = commits.get(volume.name);
  if (!slot) return startCommit(volume);
  if (slot.startedAt >= requestedAt) return slot.running;
  const next = () => startCommit(volume);
  slot.next ??= slot.running.then(next, next);
  return slot.next;
}

/** The storage address: the volume in its region, outside the Files write fence (no drive row names it). */
function storage(volume: WorkspaceVolume): DriveVolume {
  return { name: volume.name, region: volume.location, unfenced: true };
}

/** The box state and the write verdict. A box that runs answers without asking Platinum. */
async function writeVerdict(sessionId: string, volume: WorkspaceVolume): Promise<{ box: WorkspaceBoxState; writable: boolean }> {
  const box = await readBoxState(sessionId);
  if (box === 'running') return { box, writable: false };
  const at = storage(volume);
  const [info, mounts, recent] = await Promise.all([getDriveVolume(at), listVolumeMounts(at), listVolumeCommits(at, RECENT_COMMITS, { includeSide: true, signal: AbortSignal.timeout(15_000) })]);
  const verdict = workspaceVolumeWritable(box, info, mounts, recent);
  if (typeof verdict === 'boolean') return { box, writable: verdict };
  const same = await Promise.all(verdict.map(({ commit, headThen }) => sameFiles(at, headThen, commit)));
  return { box, writable: same.every(Boolean) };
}

export async function workspaceVolumeView(sessionId: string, sessionMetadata: unknown): Promise<WorkspaceVolumeView> {
  const volume = volumeOf(sessionId, sessionMetadata);
  const { box, writable } = await writeVerdict(sessionId, volume);
  return { name: volume.name, region: volume.location, mount: WORKSPACE_VOLUME_MOUNT, box, writable };
}

/**
 * A client path as the volume names it. The client speaks the box's paths:
 * `/workspace/a/b.txt`, `/workspace`, or `a/b.txt` relative to the mount. A
 * path outside the mount, or with a `.` or `..` segment, is refused.
 */
function volumePath(raw: string | undefined, opts: { allowRoot: boolean }): string {
  const value = (raw ?? '').trim();
  const invalid = () => new WorkspaceVolumeFilesError(400, 'invalid_path', 'Invalid path');
  if (value.includes('\0') || value.includes('\\')) throw invalid();
  let rest = value;
  if (value === WORKSPACE_VOLUME_MOUNT || value.startsWith(`${WORKSPACE_VOLUME_MOUNT}/`)) rest = value.slice(WORKSPACE_VOLUME_MOUNT.length);
  else if (value.startsWith('/')) throw invalid();
  const segments = rest.split('/').filter((s) => s !== '');
  if (segments.some((s) => s === '.' || s === '..')) throw invalid();
  if (!opts.allowRoot && segments.length === 0) throw invalid();
  return `/${segments.join('/')}`;
}

/** The box's path of a volume path: `/a/b.txt` → `/workspace/a/b.txt`. */
function mountPath(path: string): string {
  return path === '/' ? WORKSPACE_VOLUME_MOUNT : `${WORKSPACE_VOLUME_MOUNT}${path}`;
}

interface WorkspaceFileEntry {
  name: string;
  /** The box's path: `/workspace/a/b.txt`. */
  path: string;
  type: 'file' | 'directory';
  size: number;
  /** Milliseconds since the epoch, as storage reports it. */
  mtime: number;
}

/** Storage's root holds `lost+found`; no box shows it as a file of the session. */
const HIDDEN_AT_ROOT = new Set(['/lost+found']);
const LIST_TIMEOUT_MS = 30_000;

export async function listWorkspaceFiles(sessionId: string, sessionMetadata: unknown, rawPath: string | undefined, requestedAt: number): Promise<WorkspaceFileEntry[]> {
  const volume = volumeOf(sessionId, sessionMetadata);
  const path = volumePath(rawPath, { allowRoot: true });
  await freshen(sessionId, volume, requestedAt);
  let entries;
  try {
    // A signal skips the Files listing memo: a box that stopped a moment ago saved files a memoized listing lacks.
    entries = await listVolumeFiles(storage(volume), path, false, AbortSignal.timeout(LIST_TIMEOUT_MS));
  } catch (err) {
    // A volume nothing wrote to yet has no root folder.
    if (path === '/' && err instanceof DriveStorageError && err.status === 404 && err.code !== 'volume_not_found') return [];
    throw err;
  }
  return entries
    .filter((e) => e.type !== 'symlink' && !HIDDEN_AT_ROOT.has(e.path))
    .map((e) => ({
      name: e.path.slice(e.path.lastIndexOf('/') + 1),
      path: mountPath(e.path),
      type: e.type === 'dir' ? ('directory' as const) : ('file' as const),
      size: Number(e.size ?? 0),
      mtime: Number(e.mtime ?? 0),
    }))
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1));
}

export async function readWorkspaceFile(sessionId: string, sessionMetadata: unknown, rawPath: string | undefined, requestedAt: number, range?: string): Promise<{ path: string; response: Response }> {
  const volume = volumeOf(sessionId, sessionMetadata);
  const path = volumePath(rawPath, { allowRoot: false });
  await freshen(sessionId, volume, requestedAt);
  return { path, response: await readVolumeFile(storage(volume), path, range) };
}

/** The volume of a write, refused unless {@link workspaceVolumeWritable}. */
async function writableVolume(sessionId: string, sessionMetadata: unknown): Promise<DriveVolume> {
  const volume = volumeOf(sessionId, sessionMetadata);
  if (!(await writeVerdict(sessionId, volume)).writable) {
    throw new WorkspaceVolumeFilesError(409, 'workspace_volume_mounted', WORKSPACE_VOLUME_MOUNTED_MESSAGE);
  }
  return storage(volume);
}

export async function writeWorkspaceFile(
  sessionId: string,
  sessionMetadata: unknown,
  rawPath: string | undefined,
  body: Uint8Array<ArrayBuffer>,
  opts: { overwrite: boolean; ifMatch?: string; mime?: string },
): Promise<{ path: string; size: number; version?: string }> {
  const path = volumePath(rawPath, { allowRoot: false });
  // The upload type policy judges the path the bytes land at (`a.exe/` lands at `a.exe`).
  assertUploadType({ surface: 'workspace_file', filename: mountPath(path), mime: opts.mime, head: body.subarray(0, UPLOAD_SNIFF_BYTES) });
  const { overwrite, ifMatch } = opts;
  const written = await writeVolumeFile(await writableVolume(sessionId, sessionMetadata), path, body, { overwrite, ...(ifMatch ? { ifMatch } : {}) });
  return { path: mountPath(path), size: written.size, ...(written.version ? { version: written.version } : {}) };
}

export async function makeWorkspaceFolder(sessionId: string, sessionMetadata: unknown, rawPath: string | undefined): Promise<string> {
  const path = volumePath(rawPath, { allowRoot: false });
  await makeVolumeFolder(await writableVolume(sessionId, sessionMetadata), path);
  return mountPath(path);
}

export async function moveWorkspaceFile(sessionId: string, sessionMetadata: unknown, rawFrom: string | undefined, rawTo: string | undefined): Promise<{ from: string; to: string }> {
  const from = volumePath(rawFrom, { allowRoot: false });
  const to = volumePath(rawTo, { allowRoot: false });
  if (to === from || to.startsWith(`${from}/`)) throw new WorkspaceVolumeFilesError(400, 'invalid_move', 'A folder cannot move into itself');
  // A checked file is not renamed to a name the upload type policy refuses, as the box's rename is checked.
  assertUploadName({ surface: 'workspace_file', filename: mountPath(to) });
  await moveVolumeFile(await writableVolume(sessionId, sessionMetadata), from, to);
  return { from: mountPath(from), to: mountPath(to) };
}

export async function removeWorkspaceFile(sessionId: string, sessionMetadata: unknown, rawPath: string | undefined, recursive: boolean): Promise<string> {
  const path = volumePath(rawPath, { allowRoot: false });
  await removeVolumeFile(await writableVolume(sessionId, sessionMetadata), path, recursive);
  return mountPath(path);
}
