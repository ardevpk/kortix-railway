'use client';

import type { FileSource } from '../viewer';
import { downloadFile, saveFile, uploadFile } from '../../internal/files/runtime-files';
import { volumeBlobVersion } from '../../internal/files/session-workspace-volume';
import { useFileContent } from './hooks';
import { useBinaryBlob } from './hooks/use-binary-blob';
import { useMediaStream } from './hooks/use-media-stream';
import { useFileRefresh } from './hooks/use-file-refresh';
import { useViewerImage } from './hooks/use-shared-image';
// Do not import this component through the project-files barrel. The barrel
// reaches useGitStatus through useChangeRequests and re-enters packages/ui/src/files/runtime.
// Webpack cannot evaluate that async cycle while building this module constant.
import { FilePathBreadcrumbs } from '../project/components/file-breadcrumbs';

/**
 * Live-workspace data source for the shared file viewer/modal. The hooks are
 * module-stable and read the active sandbox, so this is a module constant.
 */
export const workspaceFileSource: FileSource = {
  id: 'sandbox-workspace',
  useFileContent,
  useBinaryBlob,
  download: downloadFile,
  upload: uploadFile,
  Breadcrumbs: FilePathBreadcrumbs,
  useRefresh: useFileRefresh,
  useSharedImage: useViewerImage,
  useMediaStream,
};

/**
 * The same workspace while its computer is parked and its /workspace is its
 * Workspace Volume: the file client reads and writes the volume, so the viewer
 * edits in place (a save lands on the exact path, only on the version read) and
 * every previewer reads these bytes instead of the box's preview server
 * (`bytesOnly`). Its own id: a swap remounts the viewer.
 */
export const volumeFileSource: FileSource = {
  ...workspaceFileSource,
  id: 'sandbox-workspace-volume',
  bytesOnly: true,
  editablePreview: true,
  save: (filePath, file, revision) => saveFile(filePath, file, revision),
  versionOf: volumeBlobVersion,
};
