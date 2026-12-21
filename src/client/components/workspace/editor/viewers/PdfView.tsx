/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A PDF, drawn by the browser's own viewer in an `<iframe>` where the engine
 * has one — and by the lazy pdf.js fallback where it does not.
 *
 * Chrome, Safari, Firefox and WKWebView render a PDF in an iframe natively, so
 * the browser path stays zero-bundle and keeps the native affordances. Android's
 * WebView has no PDF plugin: the iframe stayed blank, which is why the Android
 * shell gets pdf.js (`PdfJsView`) instead of a dead frame.
 *
 * The `sandbox` attribute is deliberately ABSENT. It would be the reflex, but a
 * sandboxed frame is treated as an opaque origin and Chrome's PDF plugin
 * refuses to initialize in one — the frame renders blank. The URL is
 * same-origin `/api/fs/raw` (or a `blob:` we made ourselves), the bytes are a
 * file the user opened, and the frame has no scripting relationship with this
 * page, so there is nothing a sandbox would be protecting against.
 */

import { Suspense, lazy } from 'preact/compat';
import { Loader2 } from 'lucide-preact';
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';
import { useByteUrl } from '@/client/components/workspace/editor/viewers/use-byte-url';
import { ViewerError } from '@/client/components/workspace/editor/viewers/ViewerError';
import { pdfViewerFallbackNeeded } from '@/client/components/workspace/editor/viewers/pdf-support';

const PdfJsView = lazy(() =>
  import('@/client/components/workspace/editor/viewers/PdfJsView').then((m) => ({ default: m.PdfJsView })),
);

interface PdfViewProps {
  source: ByteSource;
  name: string;
  revision?: number;
}

function NativePdfView({ source, name, revision = 0 }: PdfViewProps) {
  const { url, loading, error } = useByteUrl(source, revision);

  if (error) return <ViewerError name={name} message={error} />;
  if (loading || !url) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-ink/40">
        <Loader2 size={14} className="animate-spin" />
        <span>Loading PDF…</span>
      </div>
    );
  }

  return (
    <iframe
      key={url}
      src={url}
      title={name}
      className="h-full w-full flex-1 border-0 bg-paper"
    />
  );
}

export function PdfView(props: PdfViewProps) {
  if (pdfViewerFallbackNeeded()) {
    return (
      <Suspense
        fallback={(
          <div className="flex flex-1 items-center justify-center gap-2 text-xs text-ink/40">
            <Loader2 size={14} className="animate-spin" />
            <span>Loading PDF…</span>
          </div>
        )}
      >
        <PdfJsView source={props.source} name={props.name} revision={props.revision} />
      </Suspense>
    );
  }
  return <NativePdfView {...props} />;
}
