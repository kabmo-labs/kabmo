/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * GET /api/sessions/:id/slow-mode — whether this live child supports `/slow`.
 *
 * Read-only and spawn-free on purpose: the session menu probes it for every
 * row, and the agent route would resume a stopped session just to answer a
 * capability question. A session with no child answers `available:false`; the
 * menu then draws no row rather than a toggle that would spawn a process.
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { LoaderFunctionArgs } from '@kabmo-labs/kabmo-http';
import { asOmpSession, getLiveSession } from '@/server/lib/omp/rpc/session-registry';

export async function getSlowMode({ params }: LoaderFunctionArgs) {
  const sessionId = params.sessionId;
  if (!sessionId) return json({ available: false }, { status: 400 });
  const live = asOmpSession(getLiveSession(sessionId));
  if (!live?.isAlive()) return json({ available: false });
  try {
    const state = await live.proc.sendCommand<{
      slowModeSupported?: boolean;
      slowModeEnabled?: boolean;
      slowModeScope?: 'session' | 'global';
    }>({ type: 'get_state' }, 5_000);
    return json({
      available: true,
      supported: state?.slowModeSupported === true,
      enabled: state?.slowModeEnabled === true,
      scope: state?.slowModeScope ?? null,
    });
  } catch (error) {
    return json({
      available: false,
      error: error instanceof Error ? error.message : 'The agent did not answer.',
    });
  }
}