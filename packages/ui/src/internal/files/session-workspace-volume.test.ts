/**
 * The open session's /workspace files go through its Workspace Volume while
 * its computer does not run. Through the box, a read of a stopped computer
 * answered 503 and a write woke it: no file of a stopped session could be
 * listed, previewed or uploaded without starting it.
 */
import { afterEach, describe, expect, mock, test } from 'bun:test';
import { QueryClient } from '@tanstack/react-query';

type Volume = { box: string; writable: boolean };
let volume: Volume | Error = { box: 'stopped', writable: true };
const volumeCalls: string[] = [];
const boxCalls: string[] = [];
/** Paths the volume refuses a create-only write at (409, taken). */
const taken = new Set<string>();
let refuseWritesAsStarted = false;
/** The box answers reads as a stopped computer's proxy does. */
let boxNotReady = false;

const realSdk = await import('@kortix/sdk');
const { ApiError, WORKSPACE_VOLUME_MOUNTED_CODE } = realSdk;
const volumeWrite = async (op: string) => {
  if (refuseWritesAsStarted) {
    // The computer started between the state read and the write.
    volume = { box: 'running', writable: false };
    throw new ApiError('started', { status: 409, code: WORKSPACE_VOLUME_MOUNTED_CODE });
  }
  volumeCalls.push(op);
};
mock.module('@kortix/sdk', () => ({
  ...realSdk,
  getWorkspaceVolume: async () => {
    if (volume instanceof Error) throw volume;
    return { name: 'kws-s1', region: null, mount: '/workspace', ...volume };
  },
  listWorkspaceVolumeFiles: async (_p: string, _s: string, path: string) => {
    volumeCalls.push(`list ${path}`);
    return [{ name: 'a.txt', path: `${path}/a.txt`, type: 'file', size: 2, mtime: 1 }];
  },
  readWorkspaceVolumeFile: async (_p: string, _s: string, path: string) => {
    volumeCalls.push(`read ${path}`);
    return { blob: new Blob(['hi'], { type: 'application/octet-stream' }), version: '"v1"' };
  },
  writeWorkspaceVolumeFile: async (_p: string, _s: string, path: string, body: Blob, options: { overwrite?: boolean; ifMatch?: string }) => {
    if (options.overwrite === false && taken.has(path)) throw new ApiError('taken', { status: 409 });
    await volumeWrite(`write ${path} overwrite=${options.overwrite}${options.ifMatch ? ` if-match=${options.ifMatch}` : ''}`);
    return { path, size: body.size };
  },
  makeWorkspaceVolumeFolder: async (_p: string, _s: string, path: string) => volumeWrite(`mkdir ${path}`),
  moveWorkspaceVolumeFile: async (_p: string, _s: string, from: string, to: string) => volumeWrite(`move ${from} ${to}`),
  deleteWorkspaceVolumeFile: async (_p: string, _s: string, path: string) => volumeWrite(`delete ${path}`),
  listFiles: async (path: string) => {
    boxCalls.push(`list ${path}`);
    if (boxNotReady) throw new ApiError('sandbox not ready (status: stopped)', { status: 503 });
    return [];
  },
  readFile: async (path: string) => (boxCalls.push(`read ${path}`), { type: 'text', content: 'box' }),
  readBlob: async (path: string) => (boxCalls.push(`read ${path}`), new Blob(['box'])),
  uploadFile: async (_f: Blob, dir?: string, name?: string) => (boxCalls.push(`upload ${dir} ${name}`), [{ path: `${dir}/${name}`, size: 1 }]),
  writeFile: async (path: string) => (boxCalls.push(`write ${path}`), { path, bytes: 1 }),
  createFile: async (path: string) => (boxCalls.push(`create ${path}`), [{ path, size: 0 }]),
  copyFile: async (from: string, to: string) => (boxCalls.push(`copy ${from} ${to}`), [{ path: to, size: 1 }]),
  deleteFile: async (path: string) => (boxCalls.push(`delete ${path}`), true),
  mkdir: async (path: string) => (boxCalls.push(`mkdir ${path}`), true),
  renameFile: async (from: string, to: string) => (boxCalls.push(`rename ${from} ${to}`), true),
}));

const { setSessionDriveFilesScope } = await import('./session-drive-files');
const { ownerVolumeForRead, WorkspaceVolumeBusyError } = await import('./session-workspace-volume');
const files = await import('./runtime-files');

let undo: (() => void) | null = null;
afterEach(() => {
  undo?.();
  undo = null;
  volumeCalls.length = 0;
  boxCalls.length = 0;
  taken.clear();
  refuseWritesAsStarted = false;
  boxNotReady = false;
});

function openSession(state: Volume | Error) {
  volume = state;
  undo = setSessionDriveFilesScope({ projectId: 'p1', sessionId: 's1', queryClient: new QueryClient() });
}

async function everyOperation() {
  const listed = await files.listFiles('/workspace');
  const content = await files.readFile('/workspace/a.txt');
  await files.readFileAsBlob('/workspace/a.txt');
  const uploaded = await files.uploadFile(new File(['x'], 'up.txt'), '/workspace/in');
  await files.writeFile('/workspace/a.txt', new Blob(['new']));
  await files.createFile('/workspace/new.md');
  await files.mkdirFile('/workspace/dir');
  await files.renameFile('/workspace/a.txt', '/workspace/b.txt');
  await files.deleteFile('/workspace/b.txt');
  return { listed, content, uploaded };
}

describe('session workspace volume routing', () => {
  test('a stopped computer: every operation goes to the volume and none reaches the box', async () => {
    openSession({ box: 'stopped', writable: true });
    const { listed, content, uploaded } = await everyOperation();
    expect(listed).toEqual([{ name: 'a.txt', path: '/workspace/a.txt', absolute: '/workspace/a.txt', type: 'file', ignored: false }]);
    expect(content).toEqual({ type: 'text', content: 'hi', revision: '"v1"' });
    expect(uploaded).toEqual([{ path: '/workspace/in/up.txt', size: 1 }]);
    expect(volumeCalls).toEqual([
      'list /workspace',
      'read /workspace/a.txt',
      'read /workspace/a.txt',
      'write /workspace/in/up.txt overwrite=false',
      'write /workspace/a.txt overwrite=true',
      'write /workspace/new.md overwrite=false',
      'mkdir /workspace/dir',
      'move /workspace/a.txt /workspace/b.txt',
      'delete /workspace/b.txt',
    ]);
    expect(boxCalls).toEqual([]);
  });

  test('a running computer: every operation goes through the box, as before', async () => {
    openSession({ box: 'running', writable: false });
    await everyOperation();
    expect(volumeCalls).toEqual([]);
    expect(boxCalls).toEqual([
      'list /workspace',
      'read /workspace/a.txt',
      'read /workspace/a.txt',
      'upload /workspace/in undefined',
      'write /workspace/a.txt',
      'create /workspace/new.md',
      'mkdir /workspace/dir',
      'rename /workspace/a.txt /workspace/b.txt',
      'delete /workspace/b.txt',
    ]);
  });

  test('a stopped computer whose volume takes no writes yet: reads from the volume, a write is refused and never reaches (wakes) the box', async () => {
    openSession({ box: 'stopped', writable: false });
    await files.listFiles('/workspace');
    await expect(files.mkdirFile('/workspace/dir')).rejects.toMatchObject({ code: 'workspace_volume_busy', status: 409 });
    await expect(files.uploadFile(new File(['x'], 'up.txt'), '/workspace')).rejects.toBeInstanceOf(WorkspaceVolumeBusyError);
    expect(volumeCalls).toEqual(['list /workspace']);
    expect(boxCalls).toEqual([]);
  });

  test('a save lands on the exact path, only on the version it was read at; a host progress callback that throws never fails a landed upload', async () => {
    openSession({ box: 'stopped', writable: true });
    const read = await files.readFile('/workspace/notes.md');
    await files.saveFile('/workspace/notes.md', new Blob(['edited']), read.revision);
    const landed = await files.uploadFile(new File(['x'], 'up.txt'), '/workspace', undefined, {
      onProgress: () => {
        throw new Error('host render failed');
      },
    });
    expect(landed).toEqual([{ path: '/workspace/up.txt', size: 1 }]);
    expect(volumeCalls).toEqual(['read /workspace/notes.md', 'write /workspace/notes.md overwrite=true if-match="v1"', 'write /workspace/up.txt overwrite=false']);
    expect(boxCalls).toEqual([]);
  });

  test('a computer that started between the check and the write: the write goes through the box', async () => {
    openSession({ box: 'stopped', writable: true });
    refuseWritesAsStarted = true;
    expect(await files.deleteFile('/workspace/a.txt')).toBe(true);
    expect(boxCalls).toEqual(['delete /workspace/a.txt']);
  });

  test('an upload never replaces a file: a taken name lands under a suffixed name; a create over a file throws FileExistsError', async () => {
    openSession({ box: 'none', writable: true });
    taken.add('/workspace/up.txt');
    const [landed] = await files.uploadFile(new File(['x'], 'up.txt'));
    expect(landed?.path).toMatch(/^\/workspace\/up-[0-9a-f]{8}\.txt$/);
    taken.add('/workspace/new.md');
    await expect(files.createFile('/workspace/new.md')).rejects.toBeInstanceOf(realSdk.FileExistsError);
    expect(boxCalls).toEqual([]);
  });

  test('the box path stays for: no open session, a session without a volume, a path outside /workspace, a file over 64 MiB', async () => {
    volume = { box: 'stopped', writable: true };
    await files.listFiles('/workspace');
    openSession(new ApiError('no volume', { status: 404, code: 'no_workspace_volume' }));
    await files.readFile('/workspace/a.txt');
    undo?.();
    openSession({ box: 'stopped', writable: true });
    await files.listFiles('/tmp');
    await files.uploadFile(new File([new Uint8Array(65 * 1024 * 1024)], 'big.bin'), '/workspace');
    expect(volumeCalls).toEqual([]);
    expect(boxCalls).toEqual(['list /workspace', 'read /workspace/a.txt', 'list /tmp', 'upload /workspace undefined']);
  });

  test('an embedded preview of another session reads its volume while that computer does not run', async () => {
    const owner = { projectId: 'p2', sessionId: 's2' };
    volume = { box: 'stopped', writable: false };
    expect(await ownerVolumeForRead(owner, '/workspace/report.pdf')).toEqual(owner);
    expect(await ownerVolumeForRead(owner, 'report.pdf')).toEqual(owner);
    expect(await ownerVolumeForRead(owner, '/tmp/report.pdf')).toBeNull();
    volume = { box: 'running', writable: false };
    expect(await ownerVolumeForRead(owner, '/workspace/report.pdf')).toBeNull();
    volume = new ApiError('no volume', { status: 404, code: 'no_workspace_volume' });
    expect(await ownerVolumeForRead(owner, '/workspace/report.pdf')).toBeNull();
    // A state this client does not know (an API newer or older than it): the box path.
    volume = { box: 'migrating', writable: true };
    expect(await ownerVolumeForRead(owner, '/workspace/report.pdf')).toBeNull();
    openSession({ box: 'migrating', writable: true });
    await files.listFiles('/workspace');
    expect(volumeCalls).toEqual([]);
    expect(boxCalls).toEqual(['list /workspace']);
  });

  test('a computer stopped since the last look: the box answers not ready, the state is asked again, and the read goes to the volume', async () => {
    openSession({ box: 'running', writable: false });
    await files.listFiles('/workspace');
    // Stopped now; the state read a moment ago still says running.
    volume = { box: 'stopped', writable: true };
    boxNotReady = true;
    const listed = await files.listFiles('/workspace');
    expect(listed.map((n) => n.path)).toEqual(['/workspace/a.txt']);
    expect(boxCalls).toEqual(['list /workspace', 'list /workspace']);
    expect(volumeCalls).toEqual(['list /workspace']);
  });
});
