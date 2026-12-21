/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Arm the Stats sampler while a surface is actually looking at it.
 *
 * The watch is an HTTP RPC counter, so it has no connection to release it on
 * its own: a closed or reloaded tab would otherwise leave the sampler armed
 * forever. `pagehide` releases it, `pageshow` re-arms after a bfcache restore,
 * and `visibilitychange` is handled by the visibility state.
 */

import { useEffect, useState } from 'preact/hooks';
import { useRpc } from '@kabmo-labs/kabmo-ui';

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const doc = globalThis.document;
    const onChange = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => doc.removeEventListener('visibilitychange', onChange);
  }, []);
  return visible;
}

export function useStatsWatch(active: boolean): ReturnType<typeof useRpc>['error'] {
  const visible = useDocumentVisible();
  const watch = useRpc<undefined, { watching: number }>('watch');
  const unwatch = useRpc<undefined, { watching: number }>('unwatch');
  const armed = active && visible;

  useEffect(() => {
    const win = globalThis.window;
    if (!armed) return;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      void unwatch.call(undefined);
    };
    const arm = () => {
      if (!released) return;
      released = false;
      void watch.call(undefined);
    };
    const onPageHide = () => release();
    const onPageShow = () => {
      if (!document.hidden) arm();
    };
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    void watch.call(undefined);
    return () => {
      win.removeEventListener('pagehide', onPageHide);
      win.removeEventListener('pageshow', onPageShow);
      release();
    };
    // `call` is stable per method+plugin; the effect keys on what it means.
  }, [armed, watch.call, unwatch.call]);
  return watch.error;
}
