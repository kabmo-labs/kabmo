/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Provider marks a user assigned in omp's `models.yml` (`providerIcons.<slug>`).
 *
 * omp 19.4.0's `/model` hub stores either a named icon from its terminal icon
 * set (`provider:openai`, `cpu`) or a picture path (imported ones are square
 * PNGs under `provider-icons/` beside the file). Kabmo has two marks of its own
 * — the vendor glyph and the provider site's fetched favicon — so this maps the
 * file's value onto those and nothing more:
 *
 * - a name Kabmo knows (`provider:<brand>` or a bare brand) replaces the glyph;
 * - a readable picture becomes the provider's `iconUrl`, stored in the same
 *   `provider_icons` row the favicon uses, with a `models.yml:` source marker so
 *   this module can tell its rows from fetched ones;
 * - a TUI-only icon name (`cpu`, a shape from Tern's icon set) is left to
 *   `resolveProviderGlyph`, which falls through to the slug and then the
 *   initials badge. Kabmo cannot paint a terminal icon it does not have.
 *
 * The file is the authority: removing an entry must remove the override row, or
 * a stale picture would outlive the user's choice.
 */

import { stat } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import YAML from 'yaml';

import type { DbClient } from '@kabmo-labs/kabmo-db/client';
import { isRecord } from '@kabmo-labs/kabmo-guards';
import { getModelsConfigPath } from '@kabmo-labs/kabmo-omp/models-config/models-config';
import { getImageMimeFromBytes } from '@kabmo-labs/kabmo-fs/media/file-kind';
import { drawableSvg } from '@/server/lib/models/provider-icon-svg';
import {
  deleteProviderIcon,
  readProviderIconSources,
  writeProviderIcon,
} from '@/server/lib/models/provider-icon-store.server';

/** One configured value, in the shape Kabmo can render. */
export type ProviderIconOverride =
  | { kind: 'icon'; name: string }
  | { kind: 'image'; path: string };

/** Extensions omp's `isImagePath` accepts; a picture is chosen by extension there. */
const IMAGE_EXTENSIONS: Readonly<Record<string, true>> = {
  '.png': true, '.jpg': true, '.jpeg': true, '.gif': true, '.webp': true, '.bmp': true,
  '.ico': true, '.tif': true, '.tiff': true, '.avif': true, '.heic': true,
};

/** The ceiling the favicon fetch uses; a local icon is no more trusted. */
const MAX_ICON_BYTES = 512 * 1024;

/** Rows written from `models.yml` carry this prefix in `provider_icons.source`. */
const OVERRIDE_SOURCE_PREFIX = 'models.yml:';

/** `~/…` expanded the way the agents expand it, or resolved against the file. */
function resolveUserPath(value: string, baseDir: string, home: string): string {
  if (value === '~') return home;
  if (value.startsWith('~/')) return join(home, value.slice(2));
  return isAbsolute(value) ? value : resolve(baseDir, value);
}

/** An image path, resolved against `models.yml`'s directory, or undefined. */
function imagePath(value: string, baseDir: string, home: string): string | undefined {
  const extension = extname(value).toLowerCase();
  return IMAGE_EXTENSIONS[extension] ? resolveUserPath(value, baseDir, home) : undefined;
}

/**
 * Parse the `providerIcons` map. Pure so a test can pin the three shapes
 * without a file or a database; keys are folded to the slug spelling omp uses
 * for an entry.
 */
export function parseProviderIcons(
  value: unknown,
  modelsDir: string,
  home = Bun.env.HOME || Bun.env.USERPROFILE || '~',
): Map<string, ProviderIconOverride> {
  const overrides = new Map<string, ProviderIconOverride>();
  if (!isRecord(value)) return overrides;
  for (const [rawSlug, rawValue] of Object.entries(value)) {
    if (typeof rawValue !== 'string') continue;
    const slug = rawSlug.trim().toLowerCase();
    const text = rawValue.trim();
    if (!slug || !text) continue;
    const image = imagePath(text, modelsDir, home);
    if (image) {
      overrides.set(slug, { kind: 'image', path: image });
      continue;
    }
    // `provider:openai` is Tern's spelling for a logo; older files carry the
    // bare name. Anything with a path separator is neither.
    const name = (text.startsWith('provider:') ? text.slice('provider:'.length) : text).trim();
    if (!name || /[\s/\\]/.test(name)) continue;
    overrides.set(slug, { kind: 'icon', name });
  }
  return overrides;
}

/** The user's assignments, read from the same `models.yml` omp serves. */
export async function readProviderIconOverrides(): Promise<Map<string, ProviderIconOverride>> {
  try {
    const path = await getModelsConfigPath();
    if (!(await Bun.file(path).exists())) return new Map();
    const doc = YAML.parse(await Bun.file(path).text());
    const icons = isRecord(doc) ? doc.providerIcons : undefined;
    return parseProviderIcons(icons, dirname(path));
  } catch {
    // no-excuse-ok: catch — an unreadable models.yml only means "no override";
    // the fetched favicon/glyph stays and the panel keeps working.
    return new Map();
  }
}

/**
 * Store (or clear) a picture the file names, so the existing icon route can
 * serve it. The `source` marker carries the file's mtime and size, which makes
 * a rewrite of the picture a rewrite of the row — and therefore a new URL.
 */
async function syncPicture(db: DbClient, slug: string, path: string, storedSource?: string): Promise<void> {
  let marker = `${OVERRIDE_SOURCE_PREFIX}${path}`;
  try {
    const info = await stat(path);
    marker = `${marker}:${Math.floor(info.mtimeMs)}:${info.size}`;
    if (storedSource === marker) return;
    if (!info.isFile() || info.size === 0 || info.size > MAX_ICON_BYTES) {
      throw new Error('not a readable picture within the size ceiling');
    }
    const raw = new Uint8Array(await Bun.file(path).arrayBuffer());
    const mime = getImageMimeFromBytes(raw);
    if (!mime) throw new Error('no image signature');
    // The route serves these bytes to an `<img>`; a broken SVG paints nothing
    // and is rejected, exactly as the favicon fetch rejects one.
    const bytes = mime === 'image/svg+xml' ? drawableSvg(raw) : raw;
    if (!bytes) throw new Error('the SVG cannot be decoded');
    await writeProviderIcon(db, {
      slug,
      status: 'ok',
      mime,
      bytes,
      source: marker,
      fetchedAt: Math.floor(info.mtimeMs),
    });
  } catch (error) {
    await writeProviderIcon(db, {
      slug,
      status: 'missing',
      // The `:unreadable` suffix keeps the next sync from accepting this failed
      // row: a permission fix changes no mtime, so the marker would otherwise
      // match and the picture would stay missing.
      source: `${marker}:unreadable`,
      error: error instanceof Error ? error.message : 'models.yml provider icon unreadable',
      fetchedAt: Date.now(),
    });
  }
}

/**
 * Apply every assignment, and remove the rows whose entry disappeared.
 *
 * Returns the icon names the caller must stamp onto its `ProviderItem`s; a
 * picture is served through `readProviderIconUrls` like a favicon.
 */
export interface AppliedProviderIcons {
  /** Provider slug → the named icon the file assigns. */
  icons: Map<string, string>;
  /** Every slug the file assigns, picture or name: the fetch must skip these. */
  overridden: Set<string>;
}

export async function syncProviderIconOverrides(db: DbClient): Promise<AppliedProviderIcons> {
  const overrides = await readProviderIconOverrides();
  const sources = await readProviderIconSources(db);
  const icons = new Map<string, string>();

  for (const [slug, override] of overrides) {
    if (override.kind === 'icon') {
      icons.set(slug, override.name);
      // A picture URL would win over the glyph in the renderer, so the row has
      // to go when the user switches to a named icon.
      if (sources.has(slug)) await deleteProviderIcon(db, slug);
      continue;
    }
    await syncPicture(db, slug, override.path, sources.get(slug));
  }

  // An assignment that was removed must not leave its picture behind.
  for (const [slug, source] of sources) {
    if (!overrides.has(slug) && source.startsWith(OVERRIDE_SOURCE_PREFIX)) {
      await deleteProviderIcon(db, slug);
    }
  }
  return { icons, overridden: new Set(overrides.keys()) };
}
