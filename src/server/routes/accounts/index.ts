import { bindingsFor, type HandlerBinding } from '@/server/lib/route-adapter';
import * as accounts from '@/server/routes/accounts/management';

export const accountsBindings: HandlerBinding[] = [
  ...bindingsFor(accounts, '/api/accounts'),
  { method: 'POST', path: '/api/accounts/:accountId/password', handler: accounts.action },
  ...bindingsFor(accounts, '/api/accounts/:accountId', { mutating: ['POST', 'PATCH', 'DELETE'] }),
];
