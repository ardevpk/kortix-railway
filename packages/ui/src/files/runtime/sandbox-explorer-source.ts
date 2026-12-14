'use client';

import type { FileExplorerSource } from '../project/explorer-source';
import { useProjectFileSource as useMirrorFileSource } from '../project/file-source';
import { useFileList as useMirrorFileList } from '../project/hooks/use-file-list';
import { downloadFile } from '../../internal/files/runtime-files';
import { useWorkspaceVolumeSource } from '../../internal/files/session-workspace-volume';
import { volumeFileSource, workspaceFileSource } from './file-source';
import { useFileEventInvalidation, useFileSearch, useGitStatus, useServerHealth } from './hooks';
import { useDirectoryDownload } from './hooks/use-directory-download';
import { useFileCommitDiff, useFileHistory } from './hooks/use-file-history';
import { useFileList } from './hooks/use-file-list';
import {
  useFileCopy,
  useFileCreate,
  useFileDelete,
  useFileMkdir,
  useFileRename,
  useFileUpload,
} from './hooks/use-file-mutations';

/**
 * Live-sandbox explorer source: writable, searchable, health-gated. Reads the
 * active sandbox's daemon (via the server store), so it is a module
 * constant — no provider needed beyond the explorer's own store.
 */
export const sandboxExplorerSource: FileExplorerSource = {
  capabilities: {
    write: true,
    search: true,
    hiddenToggle: true,
    gitStatusChip: true,
  },
  /**
   * Bytes follow the listing. Reading from the daemon while the listing came
   * from the mirror would just move the forever-spinner into the preview modal:
   * the daemon answers the same readiness 503, and `use-file-content` re-reads
   * on a timer that a parked box never satisfies.
   *
   * The mirror source runs every render but sends its requests (the served
   * check's root listing at the session branch) only while it is the one in
   * use: the box parked. A session whose /workspace is its Workspace Volume
   * uses the volume source while parked: editable in place, every previewer on
   * the volume's bytes.
   */
  useFileViewerSource: () => {
    const { parked } = useServerHealth();
    const source = useWorkspaceVolumeSource(parked, { whileRunning: true });
    const mirror = useMirrorFileSource({ enabled: parked && source === 'other' });
    if (parked && source === 'other') return mirror;
    return source === 'volume' ? volumeFileSource : workspaceFileSource;
  },
  /**
   * The listing, from whichever source can actually answer.
   *
   * Box up: the daemon inside it — the live working tree, writable, showing
   * uncommitted edits. Box PARKED: the daemon is unreachable and no read may
   * wake it, so this reads the project's bare git mirror at the session's own
   * branch instead (the branch name IS the session id). Verified against a real
   * parked Platinum box: the daemon answers `503 sandbox_not_ready` in 2ms
   * while the mirror returns the tree in 33ms.
   *
   * A session that never published has no branch of its own: the files
   * routes then read its base branch, which is what the box checked out. A
   * read can still fail and come back empty. `DriveExplorer` treats "parked and empty" as idle rather than as
   * an empty folder, which is the one case this must not state as fact.
   *
   * A session whose /workspace is its Workspace Volume is the exception: the
   * mirror is not what its /workspace holds, and the volume answers without
   * the box. Parked, it lists through the file client, which reads the volume
   * (`internal/files/session-workspace-volume`), writable as with the box up.
   *
   * Both hooks run every render; only one is ever enabled.
   */
  useFileList: (dirPath) => {
    const { data: health, parked } = useServerHealth();
    const source = useWorkspaceVolumeSource(parked, { whileRunning: true });
    const live = useFileList(dirPath, { enabled: source === 'volume' || (!parked && health?.healthy === true) });
    const mirror = useMirrorFileList(dirPath, { enabled: parked && source === 'other' });
    return parked && source === 'other' ? mirror : live;
  },
  useReadinessParked: () => {
    const { parked } = useServerHealth();
    const source = useWorkspaceVolumeSource(parked, { whileRunning: true });
    return parked && source === 'other';
  },
  useGitStatus: () => {
    const { data: health } = useServerHealth();
    return useGitStatus({ enabled: health?.healthy === true });
  },
  useFileEventInvalidation,
  useFileSearch,
  useFileHistory,
  useFileCommitDiff,
  useFileUpload,
  useFileDelete,
  useFileMkdir,
  useFileRename,
  useFileCreate,
  useFileCopy,
  useDirectoryDownload,
  useDownloadFile: () => downloadFile,
};
