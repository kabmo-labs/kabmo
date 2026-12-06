/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * One plugin a marketplace offers, as a card.
 *
 * The same card the Panel Plugins store draws, in the same vocabulary: the
 * plugin's own MARK (so the colour mode paints it), the name over its
 * marketplace, the version, a category chip, the description, and one action.
 * This pane used to draw the catalog as a flat list of text rows with a bare
 * bordered Install button, which made a marketplace full of plugins look like a
 * settings table and left it with no mark to tint — the one surface where the
 * icon colour mode had nothing to paint.
 *
 * A catalog entry carries no icon: the mark is the NAME's own hue, exactly as a
 * plugin without a declared icon gets one in the installed grid.
 */

import { Check, Download, Loader2 } from 'lucide-preact';
import { PluginMark } from '@/client/components/common/plugin-mark';
import type { PluginCatalogItem } from '@/shared/types';

interface CatalogCardProps {
  item: PluginCatalogItem;
  installed: boolean;
  /** True while another catalog action runs, so every Install is disabled. */
  disabled: boolean;
  /** The label of the action in flight, so this card can spin its own button. */
  busy: string | null;
  workspace: string | null;
  run: (label: string, body: Record<string, unknown>) => Promise<boolean>;
}

export function CatalogCard({ item, installed, disabled, busy, workspace, run }: CatalogCardProps) {
  const spec = `${item.name}@${item.marketplace}`;
  const installing = busy === `Installing ${spec}`;

  return (
    <article className="flex flex-col gap-2 border border-ink/10 rounded-lg p-3 bg-paper hover:border-ink/20 transition-colors">
      <div className="flex items-start gap-2.5">
        <PluginMark name={item.name} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-ink truncate" title={item.name}>
            {item.name}
          </div>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[10px] font-mono text-ink/45 truncate" title={item.marketplace}>
              {item.marketplace}
            </span>
            {item.version ? <span className="text-[10px] font-mono text-ink/50">v{item.version}</span> : null}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {item.category ? (
          <span className="px-1.5 py-0.5 rounded bg-ink/5 border border-ink/10 text-[10px] text-ink/55">
            {item.category}
          </span>
        ) : null}
        {item.homepage ? (
          <a
            href={item.homepage}
            target="_blank"
            rel="noreferrer noopener"
            className="ml-auto text-[10px] text-ink/45 hover:text-ink truncate max-w-[10rem]"
            title={item.homepage}
          >
            {hostOf(item.homepage)}
          </a>
        ) : null}
      </div>

      {item.description ? (
        <p className="text-[11px] text-ink/60 leading-relaxed line-clamp-3">{item.description}</p>
      ) : null}

      <div className="mt-auto flex items-center gap-1.5 pt-1">
        {installed ? (
          <span className="flex items-center gap-1 text-[11px] text-ink/45" title="Already installed in this scope">
            <Check size={12} className="text-success-text flex-shrink-0" />
            installed
          </span>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              void run(`Installing ${spec}`, {
                type: 'install',
                spec,
                ...(workspace ? { root: workspace } : { scope: 'user' }),
              })
            }
            aria-label={`Install ${item.name} from ${item.marketplace}`}
            className="ml-auto flex items-center gap-1 px-2.5 py-1 rounded-lg border border-ink/20 text-[11px] text-ink/70 hover:text-ink hover:border-ink/40 transition-colors disabled:opacity-40"
          >
            {installing ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
            Install
          </button>
        )}
      </div>
    </article>
  );
}

/** The host of a homepage URL, so a card link reads as a name rather than a URL. */
function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}
