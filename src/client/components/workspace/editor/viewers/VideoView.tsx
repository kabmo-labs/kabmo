/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * An MP4 played by the browser's own `<video>` element.
 *
 * The alternative — a player library or a server transcode — buys nothing: the
 * raw route streams the file with range requests, so the browser seeks, buffers
 * and decodes natively at zero bundle cost. `preload="metadata"` keeps the
 * initial fetch to the container header instead of the whole file.
 *
 * A codec the shell cannot decode (HEVC in Chromium, for example) fires an
 * error on the element, which is REPORTED with the Download hint rather than
 * left as an empty black frame.
 */

import { useState } from 'preact/hooks';
import { Loader2 } from 'lucide-preact';
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';
import { useByteUrl } from '@/client/components/workspace/editor/viewers/use-byte-url';
import { ViewerError } from '@/client/components/workspace/editor/viewers/ViewerError';

interface VideoViewProps {
  source: ByteSource;
  name: string;
  revision?: number;
}

export function VideoView({ source, name, revision = 0 }: VideoViewProps) {
  const { url, loading, error } = useByteUrl(source, revision);
  // Keyed on the URL, not a boolean: a Reload that produces new bytes must
  // clear the previous failure instead of hiding the new video behind it.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (error) return <ViewerError name={name} message={error} />;
  if (loading || !url) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-ink/40">
        <Loader2 size={14} className="animate-spin" />
        <span>Loading video…</span>
      </div>
    );
  }
  if (failedUrl === url) {
    return (
      <ViewerError
        name={name}
        message="This browser could not decode this video. Download the file to play it in a desktop player."
      />
    );
  }

  return (
    <div className="flex flex-1 min-h-0 items-center justify-center bg-paper">
      <video
        key={url}
        src={url}
        title={name}
        controls
        playsInline
        preload="metadata"
        className="max-h-full max-w-full flex-1 min-h-0"
        onError={() => setFailedUrl(url)}
      />
    </div>
  );
}
