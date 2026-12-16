/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * An audio file played by the browser's own `<audio>` element.
 *
 * Same shape as `VideoView` and for the same reason: `/api/fs/raw` streams the
 * file with range requests, so seeking and buffering are native and no player
 * library is shipped. `preload="metadata"` keeps the first fetch to the header
 * instead of the whole track.
 *
 * A codec the shell cannot decode fires an `error` on the element, which is
 * REPORTED with the Download hint rather than left as a silent, inert bar.
 */

import { useState } from 'preact/hooks';
import { Loader2 } from 'lucide-preact';
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';
import { useByteUrl } from '@/client/components/workspace/editor/viewers/use-byte-url';
import { ViewerError } from '@/client/components/workspace/editor/viewers/ViewerError';

interface AudioViewProps {
  source: ByteSource;
  name: string;
  revision?: number;
}

export function AudioView({ source, name, revision = 0 }: AudioViewProps) {
  const { url, loading, error } = useByteUrl(source, revision);
  // Keyed on the URL, not a boolean: a Reload that produces new bytes must
  // clear the previous failure instead of hiding the new audio behind it.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (error) return <ViewerError name={name} message={error} />;
  if (loading || !url) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-ink/40">
        <Loader2 size={14} className="animate-spin" />
        <span>Loading audio…</span>
      </div>
    );
  }
  if (failedUrl === url) {
    return (
      <ViewerError
        name={name}
        message="This browser could not decode this audio. Download the file to play it in a desktop player."
      />
    );
  }

  return (
    <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-3 bg-paper px-6">
      <span className="max-w-full truncate font-sans text-xs text-ink/60">{name}</span>
      <audio
        key={url}
        src={url}
        title={name}
        controls
        preload="metadata"
        className="w-full max-w-md"
        onError={() => setFailedUrl(url)}
      />
    </div>
  );
}
