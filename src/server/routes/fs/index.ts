import { bindingsFor, type HandlerBinding } from '@/server/lib/route-adapter';
import { listFiles } from '@/server/routes/fs/list';
import { browseDirectories, listDirectory, readFile, readReferencedFile } from '@/server/routes/fs/read';
import { resolveFileScope } from '@/server/routes/fs/scope';
import { fileExists } from '@/server/routes/fs/exists';
import { fileDigest } from '@/server/routes/fs/digest';
import { serveRawFile } from '@/server/routes/fs/raw';
import * as fsAction from '@/server/routes/fs/action';
import * as fsArchive from '@/server/routes/fs/archive';
import * as fsGit from '@/server/routes/fs/git';
import * as fsGitMessage from '@/server/routes/fs/git-message';
import * as fsNav from '@/server/routes/fs/nav';
import * as fsGrant from '@/server/routes/fs/grant';
import * as fsReplace from '@/server/routes/fs/replace';
import * as fsSearch from '@/server/routes/fs/search';
import * as fsValidate from '@/server/routes/fs/validate';

export const fsBindings: HandlerBinding[] = [
  ...bindingsFor(fsAction, '/api/fs/action'),
  ...bindingsFor(fsArchive, '/api/fs/archive'),
  ...bindingsFor(fsGit, '/api/fs/git'),
  ...bindingsFor(fsGitMessage, '/api/fs/git-message'),
  { method: 'GET', path: '/api/fs/nav', handler: fsNav.navLoader },
  { method: 'GET', path: '/api/fs/nav/implementations', handler: fsNav.implementationsLoader },
  { method: 'GET', path: '/api/fs/nav/references', handler: fsNav.referencesLoader },
  ...bindingsFor(fsGrant, '/api/fs/grant', { mutating: ['POST'] }),
  ...bindingsFor(fsReplace, '/api/fs/replace'),
  ...bindingsFor(fsSearch, '/api/fs/search'),
  ...bindingsFor(fsValidate, '/api/fs/validate'),
  { method: 'GET', path: '/api/fs/browse', handler: browseDirectories },
  { method: 'GET', path: '/api/fs/digest', handler: fileDigest },
  { method: 'GET', path: '/api/fs/dir', handler: listDirectory },
  { method: 'GET', path: '/api/fs/exists', handler: fileExists },
  { method: 'GET', path: '/api/fs/list', handler: listFiles },
  { method: 'GET', path: '/api/fs/read', handler: readFile },
  { method: 'GET', path: '/api/fs/read-reference', handler: readReferencedFile },
  { method: 'GET', path: '/api/fs/raw', handler: serveRawFile },
  { method: 'GET', path: '/api/fs/scope', handler: resolveFileScope },
];
