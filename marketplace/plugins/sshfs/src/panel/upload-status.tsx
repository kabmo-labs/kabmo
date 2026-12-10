/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The upload queue's strip: one row per file, its bytes, its state, and the
 * controls that act on it.
 *
 * It sits at the bottom of the browser rather than in a dialog: an upload is
 * background work, and a modal would block the folder a reader wants to keep
 * browsing while it runs.
 */

import { Button } from '@kabmo-labs/kabmo-ui/components';
import { formatBytes } from '../format';
import type { UploadItem } from './upload-queue';
import { queueSummary } from './upload-queue';

export interface UploadStatusProps {
  items: readonly UploadItem[];
  onCancel: (id: string) => void;
  onCancelAll: () => void;
  onClear: () => void;
}

const TONE: Record<UploadItem['status'], string> = {
  queued: 'text-ink/45',
  sending: 'text-ink/70',
  done: 'text-success-text',
  failed: 'text-error-text',
  cancelled: 'text-ink/45',
};

function percent(item: UploadItem): string {
  if (item.size === 0) return item.status === 'done' ? '' : '';
  return `${Math.round((item.sent / item.size) * 100)}%`;
}

export function UploadStatus(props: UploadStatusProps) {
  if (props.items.length === 0) return null;
  const summary = queueSummary(props.items);
  return (
    <div class="flex max-h-36 flex-none flex-col border-t border-ink/10">
      <div class="flex min-h-8 items-center gap-2 px-2">
        <span class="text-[10px] font-semibold uppercase tracking-wider text-ink/45">Uploads</span>
        <span class="font-mono text-[10px] text-ink/40">
          {summary.active} active · {summary.done} done{summary.failed > 0 ? ` · ${summary.failed} failed` : ''}
        </span>
        <Button size="xs" className="ml-auto" disabled={summary.active === 0} onClick={props.onCancelAll}>
          Cancel all
        </Button>
        <Button size="xs" onClick={props.onClear}>
          Clear finished
        </Button>
      </div>
      <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-1">
        {props.items.map((item) => (
          <div key={item.id} class="flex items-center gap-2 py-0.5 text-[10px]">
            <span class="min-w-0 flex-1 truncate font-mono text-ink/70" title={item.path}>
              {item.name}
            </span>
            <span class="font-mono text-ink/40">
              {formatBytes(item.sent)} / {formatBytes(item.size)}
            </span>
            <span class={`w-20 truncate font-mono ${TONE[item.status]}`} title={item.error ?? undefined}>
              {item.status} {percent(item)}
            </span>
            <button
              type="button"
              class="rounded px-1 text-ink/40 hover:bg-ink/10 hover:text-ink disabled:opacity-30"
              aria-label={`Cancel ${item.name}`}
              disabled={item.status === 'done' || item.status === 'failed' || item.status === 'cancelled'}
              onClick={() => props.onCancel(item.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
