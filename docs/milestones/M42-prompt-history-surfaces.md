# Prompt history surfaces: Settings and the command palette

Prompt recall already existed in the composer: ArrowUp/ArrowDown steps the
session's recent prompts and Ctrl+R opens a searchable picker of that session's
history. `prompt_history` already records every dispatched prompt with its
session and timestamp. The missing behaviour was everywhere else the operator
looks for a prompt: a first-class Settings page and the app-wide command palette
that already hosts Go to File and Show All Commands.

Status: **done** — Settings → Prompt History and a prompt-history palette mode
(`Cmd/Ctrl+Alt+P`, plus `?` prefix and a Search Prompt History command) shipped (2026-12-17).

## What changed

- **Records API.** `GET /api/chat/prompt-history?records=1` returns deduplicated
  records (`id`, `sessionId`, `text`, `createdAt`, `sessionTitle`) newest first,
  joining `chat_sessions` for the title. The existing `{ prompts }` response
  stays byte-compatible for the composer. `DELETE ?id=` removes one row and
  `DELETE ?all=1` (optional `sessionId`) clears history; invalid ids return 400,
  a missing row returns 404, and the route still mounts before `/api/chat/:sessionId`.
- **Settings → Prompt History.** New KABMO category `prompt-history`, labelled
  through the en/id catalog. The page loads the cross-session records, searches
  with the same token matcher as the Ctrl+R picker, copies a prompt, deletes one
  row, or clears all with an inline confirmation. Loading, empty, no-match and
  error states are rendered explicitly. Each row is labelled with the session's
  title (falling back to "Untitled session", never its raw id) and the workspace
  folder name its cwd resolves to: `chat_sessions`, mock session rows,
  `harness_sessions` and omp's session scan supply the title, while
  `resolveSessionRef` plus the folder registry supply the workspace.
- **Command palette.** `workspace.promptHistory` ("Search Prompt History…") opens
  the palette in a third `prompts` mode alongside `files` and `commands`; its
  chord is `Cmd+Alt+P` on macOS and `Ctrl+Alt+P` elsewhere (the composer's
  `Ctrl+R` stays scoped to the open chat). Any
  palette accepts a `?` prefix to force prompt search (mirroring `>` for
  commands). Rows show the prompt and its session title; Enter closes the
  palette and sets the live composer draft through `composerService()` then
  focuses it. Loading, error and no-match copy describe the prompts dataset.

## Files

- `src/shared/types/prompt-history.ts`, `src/shared/lib/chat/composer/history-search.ts`
- `src/server/lib/chat/prompt-history.server.ts`, `src/server/routes/chat/prompt-history.ts`
- `src/client/hooks/chat/composer/history-records.ts`
- `src/client/hooks/commands/use-palette-items.ts`, `src/client/components/common/command-palette/index.tsx`
- `src/shared/lib/commands/catalog.ts`, `src/client/lib/commands/overlays.ts`,
  `src/client/hooks/commands/use-command-runtime.ts`
- `src/client/components/settings/categories/prompt-history-settings/`
- `src/client/components/settings/Sidebar.tsx`, `src/client/components/settings/category-content.tsx`,
  `src/shared/types/settings/state.ts`, `src/shared/lib/i18n/messages/{en,id}.ts`

## Verification

- `src/server/lib/chat/prompt-history.server.test.ts` and
  `src/server/routes/chat/prompt-history.test.ts`: deduped records with session
  title/timestamp, delete one/missing id, clear scoped and clear all, records
  response shape, route ordering.
- `src/client/components/common/command-palette/index.test.tsx`: prompt mode
  fetches records, filters by query, Enter writes the composer draft and focuses
  it; `?` prefix switches from commands to prompts.
- `src/client/components/settings/categories/prompt-history-settings/index.test.tsx`:
  list, search, delete one, and clear-all confirmation against mocked fetch.
- Full gates: lint, dead-code typecheck, consumer typecheck, e2e typecheck,
  build, line ceiling, full `bun test`, and a browser smoke on Settings and the
  command palette.
