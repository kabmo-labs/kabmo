import { Elysia } from 'elysia';
import { mountBindings, type HandlerBinding } from '@/server/lib/route-adapter';
import { agentBindings } from '@/server/routes/agent';
import { authBindings } from '@/server/routes/auth';
import { btwBindings } from '@/server/routes/btw';
import { consoleBindings } from '@/server/routes/console';
import { chamberBindings } from '@/server/routes/chamber';
import { chatBindings } from '@/server/routes/chat';
import { sessionsBindings } from '@/server/routes/sessions';
import { scheduleBindings } from '@/server/routes/schedule/bindings';
import { waitingBindings } from '@/server/routes/waiting/bindings';
import { settingsBindings } from '@/server/routes/settings';
import { fsBindings } from '@/server/routes/fs';
import { foldersBindings } from '@/server/routes/folders';
import { worktreesBindings } from '@/server/routes/worktrees';
import { filesBindings } from '@/server/routes/files';
import { downloadBindings } from '@/server/routes/download';
import { telemetryBindings } from '@/server/routes/telemetry';
import { terminalBindings } from '@/server/routes/terminal';
import { terminalWsRoutes } from '@/server/routes/terminal/ws';
import { dictationWsRoutes } from '@/server/routes/dictation/ws';
import { ttsBindings } from '@/server/routes/tts';
import { browserBindings } from '@/server/routes/browser';
import { modelsBindings } from '@/server/routes/models';
import { ompBindings } from '@/server/routes/omp';
import { updatesBindings } from '@/server/routes/updates';
import { wikiBindings } from '@/server/routes/wiki';
import { reviewBindings } from '@/server/routes/review/bindings';
import { panelsBindings } from '@/server/routes/panels/bindings';
import { pluginsBindings } from '@/server/routes/plugins/bindings';
import { realtimeWsRoutes } from '@/server/routes/realtime/ws';
import { harnessBindings } from '@/server/routes/harness';
import { healthBindings } from '@/server/routes/health';
import { wellKnownBindings } from '@/server/routes/well-known';
import { notificationsBindings } from '@/server/routes/notifications';
import { connectBindings } from '@/server/routes/connect';
import { accountsBindings } from '@/server/routes/accounts';
import { snippetBindings } from '@/server/routes/snippets';
import { budgetBindings } from '@/server/routes/usage-budgets';
import { analyticsBindings } from '@/server/routes/analytics';
import { automationBindings } from '@/server/routes/automation';
import { approvalPolicyBindings } from '@/server/routes/approvals';
import { storageBindings } from '@/server/routes/storage';
import { backupBindings } from '@/server/routes/backup';
import { pushNotificationBindings } from '@/server/routes/notifications/push';

const allBindings: HandlerBinding[] = [
  ...authBindings,
  ...accountsBindings,
  ...consoleBindings,
  // @deprecated pre-rename path; same handlers, kept for an old page.
  ...chamberBindings,
  ...agentBindings,
  ...harnessBindings,
  ...btwBindings,
  ...chatBindings,
  ...sessionsBindings,
  ...scheduleBindings,
  ...waitingBindings,
  ...settingsBindings,
  ...ttsBindings,
  ...fsBindings,
  ...foldersBindings,
  ...worktreesBindings,
  ...filesBindings,
  ...downloadBindings,
  ...telemetryBindings,
  ...terminalBindings,
  ...browserBindings,
  ...modelsBindings,
  ...ompBindings,
  ...updatesBindings,
  ...wikiBindings,
  ...reviewBindings,
  ...panelsBindings,
  ...pluginsBindings,
  ...healthBindings,
  ...notificationsBindings,
  ...connectBindings,
  ...wellKnownBindings,
  ...snippetBindings,
  ...budgetBindings,
  ...analyticsBindings,
  ...automationBindings,
  ...approvalPolicyBindings,
  ...storageBindings,
  ...backupBindings,
  ...pushNotificationBindings,
];

export const apiRoutes = mountBindings(new Elysia(), allBindings)
  .use(terminalWsRoutes)
  .use(dictationWsRoutes)
  .use(realtimeWsRoutes);
