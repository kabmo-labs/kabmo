/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * Filesystem permission denials as explicit HTTP refusals.
 *
 * Two different failures mean the same thing to a caller: a mode-000 directory
 * throws `EACCES`, and a macOS-protected folder (`~/Documents` under a process
 * TCC has not granted access to) throws `EPERM` from `scandir`. Neither is a
 * missing directory and neither deserves a generic 500 — the caller can act on
 * "Permission denied".
 */

export function isPermissionDenied(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'EACCES' || code === 'EPERM';
}

export function permissionDenied(target: string): { error: string; code: 'permission_denied' } {
  return { error: `Permission denied: ${target}`, code: 'permission_denied' };
}
