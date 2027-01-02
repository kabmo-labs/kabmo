/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * RPC commands Kabmo drives that are neither prompt paths nor pass-throughs
 * with a matching request shape.
 *
 * Split from `session-commands.ts` so the dispatcher stays under the repo's
 * per-file size ceiling, and so every verb that changes the session *file*
 * (tree navigation, labels, context reset, HTML export) sits in one place
 * where its cache invalidation is visible.
 *
 * The signatures are omp's own (`modes/rpc/rpc-types.ts`, 19.4.10). A command
 * that needs a live child is refused by the dispatcher's `isAlive` check
 * before it reaches here; the read-only tree view is answered from the file by
 * the route when no child runs.
 */

import { clearSessionFileCaches } from '@kabmo-labs/kabmo-omp/session-scan/files';
import type { SessionCommandHost } from './session-command-guards';

/** A summary is one model call on a long branch; export renders a whole
 *  transcript. Both get a window a fast local bound would fail. */
const TREE_TIMEOUT_MS = 10 * 60 * 1000;
const EXPORT_TIMEOUT_MS = 2 * 60 * 1000;
const LOCAL_TIMEOUT_MS = 30_000;

/** Every type this module answers. The dispatcher checks this table before its
 *  pass-through arm, so a typo in a name is a loud error rather than a frame
 *  omp ignores. */
export const EXTRA_COMMAND_TYPES: Record<string, true> = {
  clear_context: true,
  handoff: true,
  get_tree: true,
  navigate_tree: true,
  set_label: true,
  get_branch_messages: true,
  abort_branch_summary: true,
  export_html: true,
  set_slow_mode: true,
  set_cache_warming: true,
  // omp 19.9.2 pause gate. `paused_changed` mirrors the same change back.
  set_paused: true,
};

export async function dispatchExtraCommand(
  host: SessionCommandHost,
  command: Record<string, unknown>,
): Promise<unknown> {
  switch (command.type) {
    case 'get_tree':
      return host.proc.sendCommand({ type: 'get_tree' }, LOCAL_TIMEOUT_MS);

    case 'get_branch_messages':
      return host.proc.sendCommand({ type: 'get_branch_messages' }, LOCAL_TIMEOUT_MS);

    case 'set_label': {
      const entryId = typeof command.entryId === 'string' ? command.entryId : undefined;
      if (!entryId) throw new Error('set_label requires an entryId');
      const label = typeof command.label === 'string' ? command.label : undefined;
      await host.proc.sendCommand({ type: 'set_label', entryId, ...(label ? { label } : {}) }, LOCAL_TIMEOUT_MS);
      clearSessionFileCaches();
      return null;
    }

    case 'navigate_tree': {
      const entryId = typeof command.entryId === 'string' ? command.entryId : undefined;
      if (!entryId) throw new Error('navigate_tree requires an entryId');
      if (host.isRunning()) {
        throw new Error('Cannot navigate the session tree while the agent is working');
      }
      const customInstructions = typeof command.customInstructions === 'string' ? command.customInstructions : undefined;
      const result = await host.proc.sendCommand(
        {
          type: 'navigate_tree',
          entryId,
          ...(command.summarize === true ? { summarize: true } : {}),
          ...(customInstructions ? { customInstructions } : {}),
        },
        TREE_TIMEOUT_MS,
      );
      clearSessionFileCaches();
      return result ?? null;
    }

    case 'abort_branch_summary':
      await host.proc.sendCommand({ type: 'abort_branch_summary' }, LOCAL_TIMEOUT_MS);
      return null;

    case 'clear_context': {
      // omp refuses this mid-run; the refusal is the answer, not a reason to
      // reset the wrapper's flags before the child agreed.
      await host.proc.sendCommand({ type: 'clear_context' }, LOCAL_TIMEOUT_MS);
      clearSessionFileCaches();
      return null;
    }

    case 'handoff': {
      const customInstructions = typeof command.customInstructions === 'string'
        ? command.customInstructions
        : undefined;
      const result = await host.proc.sendCommand(
        { type: 'handoff', ...(customInstructions ? { customInstructions } : {}) },
        TREE_TIMEOUT_MS,
      );
      clearSessionFileCaches();
      return result ?? null;
    }

    case 'export_html': {
      const outputPath = typeof command.outputPath === 'string' ? command.outputPath : undefined;
      const result = await host.proc.sendCommand(
        { type: 'export_html', ...(outputPath ? { outputPath } : {}) },
        EXPORT_TIMEOUT_MS,
      );
      return result ?? null;
    }

    case 'set_slow_mode': {
      const enabled = command.enabled === true;
      const result = await host.proc.sendCommand<{ enabled?: boolean; supported?: boolean }>(
        { type: 'set_slow_mode', enabled },
        LOCAL_TIMEOUT_MS,
      );
      return { enabled: result?.enabled ?? enabled, supported: result?.supported !== false };
    }

    case 'set_cache_warming': {
      const mode = typeof command.mode === 'string' ? command.mode : undefined;
      if (!mode) throw new Error('set_cache_warming requires a mode');
      return host.proc.sendCommand({ type: 'set_cache_warming', mode }, LOCAL_TIMEOUT_MS);
    }

    case 'set_paused': {
      if (typeof command.paused !== 'boolean') throw new Error('set_paused requires a boolean paused');
      const result = await host.proc.sendCommand<{ paused?: boolean }>(
        { type: 'set_paused', paused: command.paused },
        LOCAL_TIMEOUT_MS,
      );
      const paused = typeof result?.paused === 'boolean' ? result.paused : command.paused;
      host.paused = paused;
      return { paused };
    }

    default:
      throw new Error(`Unsupported extra command: ${String(command.type)}`);
  }
}
