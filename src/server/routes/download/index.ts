/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import type { HandlerBinding } from '@/server/lib/route-adapter';
import { stageDownload } from '@/server/routes/download/stage';
import { fetchStagedDownload } from '@/server/routes/download/fetch';

export const downloadBindings: HandlerBinding[] = [
  { method: 'POST', path: '/api/download', handler: stageDownload },
  { method: 'GET', path: '/api/download/:token', handler: fetchStagedDownload },
];
