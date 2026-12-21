/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The PDF viewer for engines without a built-in PDF plugin.
 *
 * Android's WebView cannot draw a PDF in an `<iframe>`, which left a PDF tab
 * blank in the Android shell. pdf.js is loaded only from this lazy chunk, so
 * the desktop/browser path keeps using the native viewer and pays no bundle
 * cost for this fallback.
 *
 * Pages render to canvases as they approach the viewport: a long PDF does not
 * allocate every page bitmap at once, and a scroll position is preserved while
 * pages come in. The file's bytes come through `ByteSource`, so a workspace PDF
 * and a PDF delivered from the phone's file provider use the same path.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { Loader2 } from 'lucide-preact';
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs' with { type: 'file' };
import type { ByteSource } from '@/client/components/workspace/editor/viewers/bytes';
import { ViewerError } from '@/client/components/workspace/editor/viewers/ViewerError';

// The production bundler emits the worker beside the static chunks and the
// `with { type: 'file' }` import hands back a path RELATIVE TO THIS CHUNK.
// pdf.js passes `workerSrc` straight to `new Worker(...)`, which resolves
// against the PAGE URL — at `/` that turned `../pdf.worker…` into
// `/pdf.worker…` and 404ed. Dev's bundle instead hands back a root-relative
// `/_bun/asset/…`; resolving THAT against `import.meta.url` (a `file:` URL in
// dev) produced `file:///_bun/asset/…`. So only relative paths are joined to
// the chunk URL.
function resolveWorkerUrl(url: string): string {
  if (url.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  return new URL(url, import.meta.url).href;
}

GlobalWorkerOptions.workerSrc = resolveWorkerUrl(workerUrl);

interface PdfJsViewProps {
  source: ByteSource;
  name: string;
  revision?: number;
}

interface PdfState {
  doc: PDFDocumentProxy | null;
  loading: boolean;
  error: string | null;
}

/** A page placeholder that draws itself when it enters the viewport. */
function PdfPage({ doc, pageNumber }: { doc: PDFDocumentProxy; pageNumber: number }) {
  const holderRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(holder);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    void (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const base = page.getViewport({ scale: 1 });
      const available = holderRef.current?.clientWidth || 720;
      const scale = Math.max(0.5, Math.min(3, available / base.width));
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('This device cannot draw the PDF page.');
      renderTask = page.render({
        canvasContext: context,
        viewport,
        transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
      });
      await renderTask.promise;
    })().catch((err: unknown) => {
      if (cancelled) return;
      setError(err instanceof Error ? err.message : 'Could not draw this PDF page.');
    });
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [doc, pageNumber, visible]);

  return (
    <div ref={holderRef} className="flex w-full justify-center">
      {error ? (
        <span className="font-mono text-[11px] text-error-text">{error}</span>
      ) : (
        <canvas
          ref={canvasRef}
          className={visible ? 'block h-auto w-full max-w-full bg-white shadow-sm' : 'hidden'}
          aria-label={`Page ${pageNumber}`}
        />
      )}
      {!visible && !error && (
        <div className="flex aspect-[1/1.414] w-full items-center justify-center rounded bg-paper">
          <Loader2 size={14} className="animate-spin text-ink/30" />
        </div>
      )}
    </div>
  );
}

export function PdfJsView({ source, name, revision = 0 }: PdfJsViewProps) {
  const [state, setState] = useState<PdfState>({ doc: null, loading: true, error: null });
  const sourceRef = useRef(source);
  sourceRef.current = source;

  useEffect(() => {
    const load = sourceRef.current.loadBytes;
    if (!load) {
      setState({ doc: null, loading: false, error: 'This file cannot be read from here.' });
      return;
    }
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;
    setState({ doc: null, loading: true, error: null });
    void load()
      .then((bytes) => {
        if (cancelled) return null;
        task = getDocument({ data: new Uint8Array(bytes) });
        return task.promise;
      })
      .then((doc) => {
        if (!doc) return;
        if (cancelled) {
          void doc.destroy();
          return;
        }
        setState({ doc, loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Could not read this PDF.';
        setState({ doc: null, loading: false, error: message });
      });
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [source.id, revision]);

  if (state.error) return <ViewerError name={name} message={state.error} />;
  if (state.loading || !state.doc) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-xs text-ink/40">
        <Loader2 size={14} className="animate-spin" />
        <span>Loading PDF…</span>
      </div>
    );
  }

  const doc = state.doc;
  const pages = Array.from({ length: doc.numPages }, (_, index) => index + 1);
  return (
    <div className="flex-1 overflow-auto bg-ink/5 px-3 py-4" data-pdf-pages="">
      <div className="mx-auto flex w-full max-w-4xl flex-col items-center gap-4">
        {pages.map((pageNumber) => (
          <PdfPage key={pageNumber} doc={doc} pageNumber={pageNumber} />
        ))}
      </div>
    </div>
  );
}
