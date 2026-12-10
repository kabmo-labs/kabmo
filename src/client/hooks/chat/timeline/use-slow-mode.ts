/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The session menu's slow-mode row: read the live child's capability, toggle
 * the low-priority tier.
 *
 * The probe is spawn-free (`/api/sessions/:id/slow-mode`); the write goes
 * through the normal agent command, so it lands on the same child the menu read.
 */

import { useCallback, useEffect, useState } from 'preact/hooks';
import { postAgentCommand } from '@/client/hooks/chat/timeline/agent-command';

export interface SlowModeState {
  available: boolean;
  supported: boolean;
  enabled: boolean;
}

const EMPTY: SlowModeState = { available: false, supported: false, enabled: false };

export function useSlowMode(sessionId: string | number | undefined) {
  const [state, setState] = useState<SlowModeState>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionId === undefined || String(sessionId).startsWith('new-')) {
      setState(EMPTY);
      return;
    }
    let cancelled = false;
    fetch(`/api/sessions/${encodeURIComponent(String(sessionId))}/slow-mode`)
      .then((res) => (res.ok ? res.json() : null))
      .then((body: Partial<SlowModeState> | null) => {
        if (cancelled || !body) return;
        setState({
          available: body.available === true,
          supported: body.supported === true,
          enabled: body.enabled === true,
        });
      })
      .catch(() => {
        if (!cancelled) setState(EMPTY);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const toggle = useCallback(async () => {
    if (sessionId === undefined || busy) return;
    const next = !state.enabled;
    setBusy(true);
    setError(null);
    const answer = await postAgentCommand(String(sessionId), { type: 'set_slow_mode', enabled: next });
    setBusy(false);
    if (!answer.ok) {
      setError(answer.error ?? 'The agent refused the change');
      return;
    }
    setState((prev) => ({ ...prev, enabled: next }));
  }, [sessionId, busy, state.enabled]);

  return { state, busy, error, toggle };
}