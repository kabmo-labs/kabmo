/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Which hosts an outbound webhook may name. The refused list is the one the
 * first text-match let through: IPv6 loopback written another way, IPv4
 * loopback mapped into IPv6, link-local and unique-local IPv6, and a
 * trailing-dot `localhost.`.
 */

import { describe, expect, test } from 'bun:test';
import { validateWebhookUrl } from '@/server/lib/automation/webhooks.server';
import { isLocalHostname } from '@/shared/lib/net/local-hostname';

const REFUSED = [
  'http://localhost:3000/hook',
  'http://localhost.:3000/hook',
  'http://127.0.0.1:3000/hook',
  'http://[::1]:3000/hook',
  'http://[::]:3000/hook',
  'http://[fe80::1]/hook',
  'http://[fc00::1]/hook',
  'http://[fd12:3456:789a::1]/hook',
  'http://[::ffff:127.0.0.1]/hook',
  'http://[::ffff:169.254.169.254]/latest/meta-data',
  'http://169.254.169.254/latest/meta-data',
  'http://10.0.0.5/hook',
  'http://172.20.1.1/hook',
  'http://192.168.1.1/hook',
  'http://100.64.0.1/hook',
  'http://0.0.0.0/hook',
  'http://printer.local/hook',
  'http://db.internal/hook',
  'ftp://example.com/hook',
  'not a url',
];

const ACCEPTED = [
  'https://example.com/hook',
  'https://hooks.slack.com/services/x',
  'http://8.8.8.8/hook',
  'https://[2606:4700::6810:84e5]/hook',
  'http://example.com.:443/hook',
];

describe('validateWebhookUrl', () => {
  test('refuses every local, private and link-local spelling', () => {
    for (const url of REFUSED) {
      expect(validateWebhookUrl(url).ok, url).toBe(false);
    }
  });

  test('accepts a public receiver', () => {
    for (const url of ACCEPTED) {
      const result = validateWebhookUrl(url);
      expect(result.ok, url).toBe(true);
    }
  });
});

describe('isLocalHostname', () => {
  test('an IPv4-mapped IPv6 address is its IPv4 address', () => {
    expect(isLocalHostname('[::ffff:127.0.0.1]')).toBe(true);
    expect(isLocalHostname('[::ffff:8.8.8.8]')).toBe(false);
  });

  test('a malformed literal is not claimed as local', () => {
    expect(isLocalHostname('[::gg::1]')).toBe(false);
    expect(isLocalHostname('999.1.1.1')).toBe(false);
  });

  test('the trailing dot does not make a local name public', () => {
    expect(isLocalHostname('localhost.')).toBe(true);
    expect(isLocalHostname('LOCALHOST')).toBe(true);
  });
});
