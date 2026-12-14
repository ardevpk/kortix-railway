import { createRoute, z } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { MAX_DRIVE_REQUEST_BYTES } from '../../drives/limits';
import { DriveStorageError } from '../../drives/volumes';
import { callerKortixSessionId } from '../../middleware/caller-session';
import { auth, errors, json } from '../../openapi';
import { assertUploadType, UPLOAD_SNIFF_BYTES } from '../../shared/upload-type-policy';
import { isUuid } from '../../shared/validate';
import { workspaceIdParam } from '../../shared/route-params';
import { loadProjectForUser } from '../lib/access';
import { projectsApp } from '../lib/app';
import { guardSession, sessionAccessDenied } from '../lib/http-session-access';
import {
  listWorkspaceFiles,
  makeWorkspaceFolder,
  moveWorkspaceFile,
  readWorkspaceFile,
  removeWorkspaceFile,
  workspaceVolumeView,
  WorkspaceVolumeFilesError,
  writeWorkspaceFile,
} from '../lib/workspace-volume-files';

// A session's Workspace Volume: the Platinum volume every box of the session
// mounts at /workspace, as files the API reads and writes without a box
// (projects/lib/workspace-volume-files.ts). Who may use it is who may use the
// session's files through its box: whoever sees the session. A credential
// bound to another session only reads, as at the sandbox proxy.

const Params = z.object({ workspaceId: z.string(), sessionId: z.string() });
const base = '/{workspaceId}/sessions/{sessionId}/workspace-volume';

const VolumeSchema = z.object({
  name: z.string().describe('The Platinum volume, `kws-<session_id>`.'),
  region: z.string().nullable().describe('Its Platinum region; null is the home region.'),
  mount: z.literal('/workspace').describe('Where every box of the session mounts it.'),
  box: z
    .enum(['none', 'stopped', 'running'])
    .describe('`none`: no box mounts it. `stopped`: a stopped or failed box mounts it. `running`: a box is starting or running: it holds the live copy.'),
  writable: z.boolean().describe('True when writes go to the volume now. False while a box runs, or while a stopped box mounts a `git` volume: write through the box then.'),
});

const EntrySchema = z.object({
  name: z.string(),
  path: z.string().describe('The path in the box: `/workspace/…`.'),
  type: z.enum(['file', 'directory']),
  size: z.number(),
  mtime: z.number().describe('Milliseconds since the epoch.'),
});

const WriteSchema = z.object({ path: z.string(), size: z.number(), version: z.string().optional() });

type Ctx = Context;

/** The session's metadata after the project and session gates, or the refusal to return. */
async function sessionFor(c: Ctx, write: boolean): Promise<{ sessionId: string; metadata: unknown } | Response> {
  const projectId = workspaceIdParam(c);
  const sessionId = c.req.param('sessionId') ?? '';
  if (!isUuid(sessionId)) return c.json({ error: 'Invalid session id' }, 400);
  const loaded = await loadProjectForUser(c, projectId, 'read');
  if (!loaded) return c.json({ error: 'Not found' }, 404);
  const guard = await guardSession(c, loaded, sessionId, 'read');
  if (!guard.ok) return sessionAccessDenied(c, guard);
  const binding = callerKortixSessionId(c);
  if (write && binding && binding !== sessionId) {
    return c.json({ error: 'A session can only change its own workspace files', code: 'session_read_only' }, 403);
  }
  return { sessionId, metadata: guard.session.row.metadata };
}

/** A storage or volume refusal as its response; anything else propagates (a 500). */
function refusal(c: Ctx, err: unknown): Response {
  if (err instanceof WorkspaceVolumeFilesError) return c.json({ error: err.message, code: err.code }, err.status);
  if (err instanceof DriveStorageError) {
    if (err.retryAfterSeconds !== undefined) c.header('retry-after', String(err.retryAfterSeconds));
    return c.json({ error: err.message, ...(err.code ? { code: err.code } : {}) }, err.status);
  }
  throw err;
}

/**
 * The gates, then `fn`, with its storage refusals as responses. Typed `never`
 * as the other untyped session routes return (`session-drives.ts`): the
 * answers are plain Responses, which the typed handler signature does not name.
 */
async function run(c: Ctx, write: boolean, fn: (s: { sessionId: string; metadata: unknown }) => Promise<Response>): Promise<never> {
  const session = await sessionFor(c, write);
  if (session instanceof Response) return session as never;
  try {
    return (await fn(session)) as never;
  } catch (err) {
    return refusal(c, err) as never;
  }
}

const meta = (operationId: string, summary: string, description: string) => ({
  operationId,
  'x-kortix-action': 'project.read',
  'x-kortix-exposure': 'agent' as const,
  tags: ['sessions'],
  summary,
  description,
  ...auth,
});

export function registerSessionWorkspaceVolumeRoutes(): void {
  // GET /v1/projects/:projectId/sessions/:sessionId/workspace-volume
  projectsApp.openapi(
    createRoute({
      method: 'get',
      path: base,
      ...meta(
        'sessions.workspace_volume.get',
        'The session’s Workspace Volume',
        'The Platinum volume every box of the session mounts at /workspace, and whether a box mounts it now. 404 `no_workspace_volume` for a session that keeps its files on its box.',
      ),
      request: { params: Params },
      responses: { 200: json(VolumeSchema, 'Workspace Volume'), ...errors(400, 403, 404) },
    }),
    async (c) => run(c, false, async (s) => c.json(await workspaceVolumeView(s.sessionId, s.metadata))),
  );

  // GET …/workspace-volume/files?path=
  projectsApp.openapi(
    createRoute({
      method: 'get',
      path: `${base}/files`,
      ...meta('sessions.workspace_volume.files.list', 'List a folder of the Workspace Volume', 'One folder level, folders first. `path` is a box path (`/workspace/src`) or relative to /workspace. Never starts a box.'),
      request: { params: Params, query: z.object({ path: z.string().optional() }) },
      responses: { 200: json(z.object({ entries: z.array(EntrySchema) }), 'Folder entries'), ...errors(400, 403, 404, 503) },
    }),
    async (c) => run(c, false, async (s) => c.json({ entries: await listWorkspaceFiles(s.sessionId, s.metadata, c.req.query('path')) })),
  );

  // GET …/workspace-volume/files/content?path=&download=
  projectsApp.openapi(
    createRoute({
      method: 'get',
      path: `${base}/files/content`,
      ...meta('sessions.workspace_volume.files.content.get', 'Download a file of the Workspace Volume', 'Raw bytes. `download=1` adds `Content-Disposition: attachment`. Honors `Range`. Never starts a box.'),
      request: { params: Params, query: z.object({ path: z.string(), download: z.string().optional() }) },
      responses: {
        200: { description: 'File bytes', content: { 'application/octet-stream': { schema: z.any() } } },
        206: { description: 'Partial file bytes', content: { 'application/octet-stream': { schema: z.any() } } },
        ...errors(400, 403, 404, 503),
      },
    }),
    async (c) =>
      run(c, false, async (s) => {
        const { path, response } = await readWorkspaceFile(s.sessionId, s.metadata, c.req.query('path'), c.req.header('range') ?? undefined);
        const headers = new Headers({ 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' });
        for (const h of ['content-length', 'content-range', 'etag', 'accept-ranges']) {
          const value = response.headers.get(h);
          if (value) headers.set(h, value);
        }
        const download = c.req.query('download');
        if (download === '1' || download === 'true') {
          headers.set('content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.slice(path.lastIndexOf('/') + 1))}`);
        }
        return new Response(response.body, { status: response.status, headers });
      }),
  );

  // PUT …/workspace-volume/files/content?path=&overwrite=
  projectsApp.openapi(
    createRoute({
      method: 'put',
      path: `${base}/files/content`,
      ...meta(
        'sessions.workspace_volume.files.content.put',
        'Write a file to the Workspace Volume',
        `The request body is the file, at most ${MAX_DRIVE_REQUEST_BYTES / 1024 / 1024} MiB. \`overwrite=false\` refuses an existing path (409). \`If-Match\` lands the write only on that version. 409 \`workspace_volume_mounted\` while a box mounts the volume. Never starts a box.`,
      ),
      request: { params: Params, query: z.object({ path: z.string(), overwrite: z.string().optional() }) },
      responses: { 200: json(WriteSchema, 'Written'), ...errors(400, 403, 404, 409, 413, 415, 503) },
    }),
    async (c) =>
      run(c, true, async (s) => {
        const declared = Number(c.req.header('content-length') ?? NaN);
        const tooLarge = () => c.json({ error: `One write carries at most ${MAX_DRIVE_REQUEST_BYTES / 1024 / 1024} MiB.`, code: 'payload_too_large' }, 413);
        if (Number.isFinite(declared) && declared > MAX_DRIVE_REQUEST_BYTES) return tooLarge();
        const body = new Uint8Array(await c.req.arrayBuffer());
        if (body.byteLength > MAX_DRIVE_REQUEST_BYTES) return tooLarge();
        const path = c.req.query('path') ?? '';
        assertUploadType({ surface: 'workspace_file', filename: path, mime: c.req.header('content-type'), head: body.subarray(0, UPLOAD_SNIFF_BYTES) });
        const ifMatch = c.req.header('if-match');
        const written = await writeWorkspaceFile(s.sessionId, s.metadata, path, body, {
          overwrite: c.req.query('overwrite') !== 'false',
          ...(ifMatch ? { ifMatch } : {}),
        });
        return c.json(written);
      }),
  );

  // POST …/workspace-volume/files/mkdir
  projectsApp.openapi(
    createRoute({
      method: 'post',
      path: `${base}/files/mkdir`,
      ...meta('sessions.workspace_volume.files.mkdir', 'Create a folder in the Workspace Volume', 'With any missing parents; an existing folder is fine. 409 `workspace_volume_mounted` while a box runs (write through the box then).'),
      request: { params: Params, body: { content: { 'application/json': { schema: z.object({ path: z.string() }) } } } },
      responses: { 200: json(z.object({ path: z.string() }), 'Created'), ...errors(400, 403, 404, 409, 503) },
    }),
    async (c) =>
      run(c, true, async (s) => {
        const { path } = await c.req.json<{ path?: string }>();
        return c.json({ path: await makeWorkspaceFolder(s.sessionId, s.metadata, path) });
      }),
  );

  // POST …/workspace-volume/files/move
  projectsApp.openapi(
    createRoute({
      method: 'post',
      path: `${base}/files/move`,
      ...meta('sessions.workspace_volume.files.move', 'Rename or move a file or folder in the Workspace Volume', 'Never over an existing path (409). 409 `workspace_volume_mounted` while a box runs (write through the box then).'),
      request: { params: Params, body: { content: { 'application/json': { schema: z.object({ from: z.string(), to: z.string() }) } } } },
      responses: { 200: json(z.object({ from: z.string(), to: z.string() }), 'Moved'), ...errors(400, 403, 404, 409, 503) },
    }),
    async (c) =>
      run(c, true, async (s) => {
        const { from, to } = await c.req.json<{ from?: string; to?: string }>();
        return c.json(await moveWorkspaceFile(s.sessionId, s.metadata, from, to));
      }),
  );

  // DELETE …/workspace-volume/files?path=&recursive=
  projectsApp.openapi(
    createRoute({
      method: 'delete',
      path: `${base}/files`,
      ...meta('sessions.workspace_volume.files.delete', 'Delete a file or folder of the Workspace Volume', '`recursive=true` deletes a folder with its contents. 409 `workspace_volume_mounted` while a box runs (write through the box then).'),
      request: { params: Params, query: z.object({ path: z.string(), recursive: z.string().optional() }) },
      responses: { 200: json(z.object({ path: z.string() }), 'Deleted'), ...errors(400, 403, 404, 409, 503) },
    }),
    async (c) =>
      run(c, true, async (s) => c.json({ path: await removeWorkspaceFile(s.sessionId, s.metadata, c.req.query('path'), c.req.query('recursive') === 'true') })),
  );
}
