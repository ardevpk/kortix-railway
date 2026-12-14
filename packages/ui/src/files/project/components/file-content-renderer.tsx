'use client';

import {
  FileContentRenderer as BaseFileContentRenderer,
  FileSourceProvider,
  getFileCategory,
  getLanguageFromExt,
  type FileCategory,
  type FileContentRendererProps,
} from '../../viewer';
import { useHeldFileSource } from '../../viewer/file-source';
import { useFileExplorerSource } from '../explorer-source';

// Re-export the shared helpers/types so existing import sites keep working.
export { getFileCategory, getLanguageFromExt };
export type { FileCategory, FileContentRendererProps };

/** The shared file viewer, bound to the explorer's injected data source. */
export function FileContentRenderer(props: FileContentRendererProps) {
  const { source, onUnsavedChange } = useHeldFileSource(useFileExplorerSource().useFileViewerSource(), props.onUnsavedChange);
  return (
    <FileSourceProvider value={source}>
      {/* `key={source.id}`: the explorer source can swap implementations
          between renders (the sandbox explorer swaps to the parked mirror
          source and back). The two have different hook sequences, so the
          viewer must remount rather than reuse the other source's hook state.
          See `FileSource.id`. Not while the viewer holds unsaved edits:
          the source it opened them from stays. */}
      <BaseFileContentRenderer key={source.id} {...props} onUnsavedChange={onUnsavedChange} />
    </FileSourceProvider>
  );
}
