/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one place that builds and clicks a download anchor.
 *
 * Every surface that hands the host a file — the editor's text, image and byte
 * paths, the session exports, the pairing QR — goes through here, and the URL
 * is always an HTTP route the host fetches with its own session cookie. A
 * native shell cannot download a `blob:` URL: Android's download listener
 * ignores it, `WKWebView` treats it as a document and WebKitGTK cancels it.
 */

/** Append one query parameter without touching existing ones or a fragment. */
export function withQueryParam(url: string, key: string, value: string): string {
  const hashIndex = url.indexOf('#');
  const base = hashIndex === -1 ? url : url.slice(0, hashIndex);
  const hash = hashIndex === -1 ? '' : url.slice(hashIndex);
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}${encodeURIComponent(key)}=${encodeURIComponent(value)}${hash}`;
}

/** The same server file, marked to be saved rather than shown. */
export function withDownloadFlag(url: string): string {
  return withQueryParam(url, 'download', '1');
}

/**
 * Hand a same-origin URL to the host as a download named `name`.
 *
 * The anchor is attached for the click because WebKit dismisses an activation
 * on a detached anchor; it is removed immediately after so the DOM does not
 * accumulate download controls.
 */
export function saveUrl(url: string, name: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/**
 * Stage page-held bytes on the server, then download the returned HTTP URL.
 *
 * A native shell's download manager can only fetch an HTTP URL, so an unsaved
 * editor buffer or a handle-backed document is posted to `/api/download`
 * first. The response is validated before the anchor runs, so a refusal is an
 * error rather than a saved JSON body.
 */
export async function stageDownload(blob: Blob, name: string): Promise<void> {
  const form = new FormData();
  form.append('name', name);
  form.append('type', blob.type);
  form.append('file', blob, name);

  const response = await fetch('/api/download', { method: 'POST', body: form });
  const body = (await response.json().catch(() => null)) as
    | { ok?: boolean; url?: string; name?: string; error?: string }
    | null;
  if (!response.ok || !body?.ok || typeof body.url !== 'string') {
    throw new Error(body?.error ?? `HTTP ${response.status}`);
  }

  saveUrl(body.url, body.name ?? name);
}
