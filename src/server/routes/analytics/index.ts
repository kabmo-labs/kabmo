/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { json } from '@kabmo-labs/kabmo-http';
import type { HandlerBinding } from '@/server/lib/route-adapter';
import { analyticsCsv, refreshAnalytics, type AnalyticsFilters } from '@/server/lib/analytics/query.server';

function filtersFrom(url: URL): AnalyticsFilters {
  const filters: AnalyticsFilters = {};
  const project = url.searchParams.get('project')?.trim();
  const harness = url.searchParams.get('harness')?.trim();
  const model = url.searchParams.get('model')?.trim();
  const from = Number(url.searchParams.get('from'));
  const to = Number(url.searchParams.get('to'));
  if (project) filters.project = project;
  if (harness) filters.harness = harness;
  if (model) filters.model = model;
  if (Number.isFinite(from) && from > 0) filters.from = from;
  if (Number.isFinite(to) && to > 0) filters.to = to;
  return filters;
}

const get: HandlerBinding = {
  method: 'GET',
  path: '/api/analytics',
  handler: async ({ request }) => {
    const url = new URL(request.url);
    const filters = filtersFrom(url);
    const { summary, scanned } = await refreshAnalytics(filters);
    if (url.searchParams.get('format') === 'csv') {
      return new Response(analyticsCsv(summary), {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="kabmo-run-analytics.csv"',
          'Cache-Control': 'no-store',
        },
      });
    }
    return json({ ...summary, scanned, generatedAt: Date.now() }, { headers: { 'Cache-Control': 'no-store' } });
  },
};

export const analyticsBindings: HandlerBinding[] = [get];
