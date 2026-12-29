/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Whether a host names a machine the server can reach as "here": loopback, a
 * private network, link-local, or a cloud metadata address.
 *
 * Outbound requests to a user-supplied URL (a webhook receiver) must not be
 * sent there. Matching the hostname as TEXT is what the first version did, and
 * it caught literals only by their spelling: `[fe80::1]`, `[::ffff:127.0.0.1]`
 * (IPv4 loopback written as IPv6), `[fc00::1]` and a trailing-dot `localhost.`
 * all passed it. The address is therefore PARSED and checked by its bytes, and
 * a name is checked after its trailing dot is dropped.
 *
 * This reads spelling only. A public-looking name can still resolve to a
 * private address; that is the resolver's answer, not this function's.
 */

/** IPv4 as four octets, or null. */
function ipv4Octets(host: string): number[] | null {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return null;
  const octets = match.slice(1).map(Number);
  return octets.every((octet) => octet <= 255) ? octets : null;
}

/**
 * IPv6 as 16 bytes, or null. Accepts `::` compression, a leading or trailing
 * empty half, and an embedded IPv4 tail (`::ffff:127.0.0.1`).
 */
function ipv6Bytes(host: string): number[] | null {
  const bare = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (!bare.includes(':')) return null;
  const halves = bare.split('::');
  if (halves.length > 2) return null;
  const groupsOf = (half: string): number[] | null => {
    if (!half) return [];
    const parts = half.split(':');
    const groups: number[] = [];
    for (const [index, part] of parts.entries()) {
      if (part.includes('.')) {
        // An IPv4 tail is only valid as the last part of the whole address.
        if (halves.length === 2 ? half !== halves[1] : index !== parts.length - 1) return null;
        const octets = ipv4Octets(part);
        if (!octets) return null;
        groups.push(octets[0] * 256 + octets[1], octets[2] * 256 + octets[3]);
        continue;
      }
      if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
      groups.push(Number.parseInt(part, 16));
    }
    return groups;
  };
  const head = groupsOf(halves[0]);
  const tail = halves.length === 2 ? groupsOf(halves[1]) : [];
  if (!head || !tail) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 0 : missing !== 0) return null;
  const groups = halves.length === 2 ? [...head, ...Array<number>(missing).fill(0), ...tail] : head;
  const bytes: number[] = [];
  for (const group of groups) bytes.push(group >> 8, group & 0xff);
  return bytes;
}

function isNonPublicIpv4([a, b]: number[]): boolean {
  return a === 0 || a === 10 || a === 127
    || (a === 100 && b >= 64 && b <= 127) // shared address space (CGNAT)
    || (a === 169 && b === 254) // link-local, including cloud metadata
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19)) // benchmarking
    || a >= 224; // multicast, reserved, broadcast
}

function isNonPublicIpv6(bytes: number[]): boolean {
  const loopback = bytes.slice(0, 15).every((byte) => byte === 0) && bytes[15] === 1;
  const unspecified = bytes.every((byte) => byte === 0);
  const linkLocal = bytes[0] === 0xfe && (bytes[1] & 0xc0) === 0x80;
  const uniqueLocal = (bytes[0] & 0xfe) === 0xfc;
  // IPv4-mapped (`::ffff:a.b.c.d`): the address IS the IPv4 one.
  const mapped = bytes.slice(0, 10).every((byte) => byte === 0) && bytes[10] === 0xff && bytes[11] === 0xff;
  if (mapped) return isNonPublicIpv4(bytes.slice(12));
  return loopback || unspecified || linkLocal || uniqueLocal;
}

/**
 * Whether `hostname` (as the URL parser returns it, brackets kept for IPv6)
 * names a loopback, private, link-local or otherwise non-public machine.
 */
export function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.home.arpa')) return true;
  const octets = ipv4Octets(host);
  if (octets) return isNonPublicIpv4(octets);
  const bytes = ipv6Bytes(host);
  return bytes ? isNonPublicIpv6(bytes) : false;
}
