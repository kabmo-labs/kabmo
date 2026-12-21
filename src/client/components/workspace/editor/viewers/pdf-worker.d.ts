/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The pdf.js worker is emitted as a static asset by Bun's `with { type: 'file' }`
 * import; the module's default export is the URL the page can hand to
 * `GlobalWorkerOptions.workerSrc`.
 */
declare module 'pdfjs-dist/build/pdf.worker.min.mjs' {
  const url: string;
  export default url;
}
