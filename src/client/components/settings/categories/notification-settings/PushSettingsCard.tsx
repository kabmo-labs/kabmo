/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useCallback, useEffect, useState } from 'preact/hooks';

interface PushSubscriptionSummary {
  id: string;
  endpoint: string;
  userAgent: string;
  failureCount: number;
}

interface NtfyChannel {
  id: string;
  url: string;
  topic: string;
}

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

/** Settings → Notifications → Web Push and external ntfy channel. */
export function PushSettingsCard() {
  const [publicKey, setPublicKey] = useState('');
  const [subscriptions, setSubscriptions] = useState<PushSubscriptionSummary[]>([]);
  const [channels, setChannels] = useState<NtfyChannel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [ntfyUrl, setNtfyUrl] = useState('');
  const [ntfyTopic, setNtfyTopic] = useState('');
  const [supported] = useState(() => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window);
  const [subscribed, setSubscribed] = useState(false);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications/push');
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to load push settings.');
      setPublicKey(typeof body.publicKey === 'string' ? body.publicKey : '');
      setSubscriptions(Array.isArray(body.subscriptions) ? body.subscriptions : []);
      setChannels(Array.isArray(body.channels) ? body.channels : []);
      if (supported) {
        const registration = await navigator.serviceWorker.getRegistration();
        const existing = await registration?.pushManager.getSubscription();
        setSubscribed(Boolean(existing));
      }
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [supported]);

  useEffect(() => {
    void load();
  }, [load]);

  const enablePush = useCallback(async () => {
    try {
      if (!supported) throw new Error('This browser does not expose Web Push. On iOS, install Kabmo to the Home Screen first.');
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') throw new Error('Notification permission was not granted.');
      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const existing = await registration.pushManager.getSubscription();
      const subscription = existing ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
      });
      const json = subscription.toJSON();
      const response = await fetch('/api/notifications/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to register this device.');
      setSubscriptions(body.subscriptions ?? []);
      setSubscribed(true);
      setMessage('This device will receive Web Push notifications while Kabmo is closed.');
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [publicKey, supported]);

  const disablePush = useCallback(async () => {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch('/api/notifications/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        await subscription.unsubscribe();
      }
      setSubscribed(false);
      setMessage('Web Push disabled for this device.');
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [load]);

  const addChannel = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: ntfyUrl, topic: ntfyTopic }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : 'Failed to add the channel.');
      setChannels(body.channels ?? []);
      setNtfyUrl('');
      setNtfyTopic('');
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, [ntfyTopic, ntfyUrl]);

  const removeChannel = useCallback(async (id: string) => {
    const response = await fetch(`/api/notifications/channels/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(typeof body.error === 'string' ? body.error : 'Failed to remove the channel.');
      return;
    }
    setChannels(body.channels ?? []);
  }, []);

  return (
    <div className="bg-paper border border-ink/15 rounded-lg p-4 shadow-xs space-y-4">
      <div>
        <div className="text-sm font-semibold text-ink">Push delivery (closed browser)</div>
        <p className="text-ink/65 text-[11px] mt-1 leading-relaxed">
          Web Push works while this tab is closed. On iPhone and iPad it requires Kabmo installed to the Home Screen and a supported iOS version. A self-hosted ntfy topic is an alternative when you cannot use browser push.
        </p>
      </div>
      {error && <p className="rounded-lg border border-ink/10 bg-ink/[0.03] px-3 py-2 text-[11px] text-ink/70">{error}</p>}
      {message && <p className="text-[11px] text-ink/60">{message}</p>}
      <div className="flex flex-wrap items-center gap-2">
        {subscribed ? (
          <button type="button" onClick={() => void disablePush()} className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink">
            Disable push on this device
          </button>
        ) : (
          <button
            type="button"
            disabled={!publicKey}
            onClick={() => void enablePush()}
            className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink disabled:opacity-50"
          >
            Enable push on this device
          </button>
        )}
        <span className="text-[10px] text-ink/55">{subscriptions.length} subscribed device{subscriptions.length === 1 ? '' : 's'}</span>
      </div>
      {subscriptions.length > 0 && (
        <ul className="divide-y divide-ink/10 border-t border-ink/10">
          {subscriptions.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between py-2 text-[10px] text-ink/60">
              <span className="truncate">{entry.endpoint}</span>
              <span>{entry.failureCount > 0 ? `${entry.failureCount} failed` : 'ok'}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="border-t border-ink/10 pt-3 space-y-2">
        <div className="text-xs font-medium text-ink">ntfy channel</div>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label="ntfy server URL"
            placeholder="https://ntfy.sh"
            value={ntfyUrl}
            onInput={(event) => setNtfyUrl(event.currentTarget.value)}
            className="flex-1 rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink"
          />
          <input
            aria-label="ntfy topic"
            placeholder="topic"
            value={ntfyTopic}
            onInput={(event) => setNtfyTopic(event.currentTarget.value)}
            className="w-32 rounded-md border border-ink/15 bg-paper px-2 py-1.5 text-xs text-ink"
          />
          <button
            type="button"
            disabled={!ntfyUrl.trim() || !ntfyTopic.trim()}
            onClick={() => void addChannel()}
            className="rounded-md border border-ink/20 px-3 py-1.5 text-xs text-ink disabled:opacity-50"
          >
            Add
          </button>
        </div>
        {channels.map((channel) => (
          <div key={channel.id} className="flex items-center justify-between text-[11px] text-ink/70">
            <span className="truncate">{channel.url}/{channel.topic}</span>
            <button type="button" onClick={() => void removeChannel(channel.id)} className="text-ink/60">Remove</button>
          </div>
        ))}
      </div>
    </div>
  );
}
