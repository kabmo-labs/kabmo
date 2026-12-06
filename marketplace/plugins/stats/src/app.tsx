/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The Stats plugin's app half: a right-panel view of what the omp stack uses.
 *
 * ## It renders what the server measured
 *
 * A browser cannot read another process's RSS or CPU, so every figure here comes
 * from the server half — over the plugin's own realtime topic, which the host
 * pushes on each sample. There is no poll: `useRealtime` re-renders on every
 * push, and `watch`/`unwatch` around the mount is what arms the server's
 * sampler, so closing the panel stops the sampling rather than leaving a loop
 * running for a view nobody is looking at.
 *
 * ## Two states that are not "empty"
 *
 * - **The first sample has no CPU.** A rate needs two readings, so the first
 *   snapshot carries RSS and the process list with a `—` in the CPU column. That
 *   is a real state and the panel says so instead of printing `0.0%`.
 * - **A platform with no probe says so.** Windows has no subprocess-free route
 *   to a foreign process's CPU, and the panel reports that rather than drawing
 *   an empty table that reads as "nothing is running".
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import { definePluginApp } from '@kabmo-labs/kabmo-sdk/app';
import { usePanelHost, useRealtime, useRpc } from '@kabmo-labs/kabmo-ui';
import { Empty, Note, PanelBody } from '@kabmo-labs/kabmo-ui/components';

import { KillConfirm } from './KillConfirm';
import { ProcessTable } from './ProcessTable';
import { Sparkline } from './Sparkline';
import { MachineFacts, TotalsBar } from './TotalsBar';
import { StatsHeaderReadout } from './HeaderReadout';
import { formatAge, formatBytes, formatPercent } from './format';
import type { KillOutcome } from './kill';
import type { ProcessRow, StatsSnapshot } from './sampler';

function StatsPanel() {
  const host = usePanelHost();
  const realtime = useRealtime<StatsSnapshot>();
  const watch = useRpc<undefined, { watching: number }>('watch');
  const unwatch = useRpc<undefined, { watching: number }>('unwatch');
  // The same method the HTTP route's `?refresh=1` uses: it takes a sample NOW
  // instead of waiting for the loop's next tick. The value it answers with is
  // deliberately NOT rendered — the topic is the one source of truth for every
  // subscriber, and the force call publishes to it, so reading the RPC's own
  // reply would put a second copy of the same snapshot on screen.
  const sample = useRpc<{ force?: boolean }, StatsSnapshot>('snapshot');
  // The kill call and the row it is aimed at. A refusal comes back as a RESULT
  // (the server never throws for one), so the sentence belongs in the dialog
  // rather than in a toast that can vanish while the reader looks away.
  const kill = useRpc<{ pid: number }, KillOutcome>('kill');
  const [killTarget, setKillTarget] = useState<ProcessRow | null>(null);
  const [killError, setKillError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  // Arm the server's sampler while this panel is on screen, and disarm it on
  // unmount. `active` is the host's own "this is the view being shown" flag, so
  // a panel hidden behind another stops sampling — and a panel that is enabled
  // but not active still renders, which is why the two are checked separately.
  useEffect(() => {
    if (!host.active) return;
    void watch.call(undefined);
    return () => {
      void unwatch.call(undefined);
    };
    // `call` is stable per method+plugin; the effect keys on what it means.
  }, [host.active, watch.call, unwatch.call]);

  // The age label needs a clock of its own: no sample arrives while the stack is
  // idle, so a stamp would sit at "just now" forever without one.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const snapshot = realtime.value;
  const history = useMemo(() => snapshot?.history ?? null, [snapshot]);
  // The kit's realtime state exposes `stale`/`isLoading`/`refresh` but no
  // in-flight flag — the RPC call's own `pending` is the honest spinner.
  const refreshing = sample.pending;

  /**
   * The Refresh control: one sample now, then the topic resync.
   *
   * The forced sample is what measures, and its publish is how every subscriber
   * — this panel and the navbar readout — sees the result. The resync that
   * follows is for the socket that missed that publish: without it the button
   * spins and the panel keeps the numbers it already had, which reads as a
   * measurement that found nothing new.
   */
  async function refreshNow(): Promise<void> {
    await sample.call({ force: true });
    realtime.refresh();
  }

  /** Run the confirmed kill, then take a sample so the row disappears. */
  async function confirmKill(): Promise<void> {
    if (!killTarget) return;
    const outcome = await kill.call({ pid: killTarget.pid });
    if (!outcome.ok) {
      setKillError(outcome.error.message);
      return;
    }
    const value = outcome.value as KillOutcome;
    if (!value.killed) {
      setKillError(value.reason);
      return;
    }
    setKillTarget(null);
    setKillError(null);
    // The row is still in the snapshot the table is drawing; a forced sample
    // publishes the table without it instead of leaving a dead pid on screen.
    void sample.call({ force: true });
  }

  // The arm attempt is also the LIVENESS probe: a plugin whose server half is
  // not loaded answers this route with a 404, which the kit reports as
  // `plugin_not_loaded`. That is the state a plugin installed into a running
  // Kabmo sits in until its server half loads — and the reason this panel
  // used to open on "No sample yet." with nothing on screen to explain it.
  const serverDown = watch.error?.code === 'plugin_not_loaded';

  if (!snapshot && serverDown) {
    return (
      <PanelBody>
        <div class="flex flex-col gap-2 p-2">
          <Note tone="error">The Stats server half is not running, so nothing is being measured.</Note>
          <Note>
            It loads when Kabmo starts. If you just installed or updated this plugin, restart Kabmo — a fresh
            start loads it. If it is already running, check the plugin is enabled in Settings → Plugins Kabmo.
          </Note>
        </div>
      </PanelBody>
    );
  }

  if (!snapshot) {
    return (
      <PanelBody>
        <Empty>Sampling the process table…</Empty>
      </PanelBody>
    );
  }

  if (!snapshot.probe.supported && snapshot.rows.length === 0) {
    return (
      <PanelBody>
        <Note tone="error">{snapshot.error ?? `No process probe for ${snapshot.probe.name}.`}</Note>
      </PanelBody>
    );
  }

  return (
    <PanelBody>
      <div class="-m-3 p-2 flex flex-col">
        <TotalsBar snapshot={snapshot} onRefresh={() => void refreshNow()} refreshing={refreshing} />

        {history ? (
          <div class="flex flex-col gap-1.5 border-b border-ink/10 px-3 py-2">
            <Sparkline values={history.memory} label={snapshot.memorySource === 'rss' ? 'rss' : 'mem'} tone="text-info" format={formatBytes} />
            <Sparkline values={history.cpuPercent} label="cpu" tone="text-warning" format={(value) => formatPercent(value)} />
          </div>
        ) : null}

        <ProcessTable
          snapshot={snapshot}
          onRequestKill={(row) => {
            setKillError(null);
            setKillTarget(row);
          }}
        />

        <div class="flex flex-col gap-2 px-3 py-3 border-t border-ink/10">
          <div class="flex items-center gap-2">
            <span class="text-[10px] uppercase font-mono text-ink/40">Machine</span>
            <span class="ml-auto text-[10px] font-mono text-ink/40">
              {realtime.stale ? 'stale — ' : ''}
              {formatAge(snapshot.sampledAt, now)} · probe {snapshot.probe.name}
            </span>
          </div>
          <MachineFacts snapshot={snapshot} />

          {snapshot.daemons.length > 0 ? (
            <div class="flex flex-col gap-1">
              <span class="text-[10px] uppercase font-mono text-ink/40">omp daemons</span>
              {snapshot.daemons.map((daemon) => (
                <div key={`${daemon.name}:${daemon.pid}`} class="flex items-center gap-2 text-[10px] font-mono">
                  <span class="text-ink/70 truncate" title={daemon.projectDir || undefined}>
                    {daemon.name}
                  </span>
                  <span class="text-ink/40">pid {daemon.pid}</span>
                  <span class="text-ink/40">{daemon.state}</span>
                  {daemon.brokerPid !== null ? <span class="text-ink/30">broker {daemon.brokerPid}</span> : null}
                  {/* The registry is read machine-wide, so a daemon for another
                      project is visible here — naming its project is what keeps
                      that readable rather than a mystery in the totals. */}
                  {daemon.projectDir ? (
                    <span class="ml-auto text-ink/30 truncate" title={daemon.projectDir}>
                      {daemon.projectDir.slice(daemon.projectDir.lastIndexOf('/') + 1)}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          <span class="text-[10px] font-mono text-ink/35">
            {formatBytes(snapshot.total.memory)} across {snapshot.total.processes} processes
          </span>
        </div>

        {killTarget ? (
          <KillConfirm
            row={killTarget}
            pending={kill.pending}
            error={killError}
            onCancel={() => {
              setKillTarget(null);
              setKillError(null);
            }}
            onConfirm={() => void confirmKill()}
          />
        ) : null}
      </div>
    </PanelBody>
  );
}

export default definePluginApp((app) => {
  app.rightPanel({
    id: 'stats',
    // The bar shows `<title> — <plugin name>`, so this is the half that names
    // the VIEW: `Stats` here would read `Stats — Stats`.
    title: 'Resources',
    // The host draws the panel's title row.
    chrome: 'host',
    component: StatsPanel,
    // Telemetry tables need room before they wrap — the same floor the
    // Kabmo's own Context view takes.
    minWidth: 420,
  });
  // The navbar readout: CPU and RAM in two columns, and a click that opens the
  // panel above. `opensPanel` names the SLOT, not a column — the host resolves
  // it to this plugin's `rightPanel` instance and shows it wherever the user
  // placed it (left dock, right column, or the phone drawer that holds it).
  app.headerPanel({
    id: 'resources',
    title: 'Stats — CPU & RAM',
    component: StatsHeaderReadout,
    opensPanel: 'rightPanel',
  });
});
