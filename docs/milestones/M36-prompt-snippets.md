# Saved prompt snippets

Research, 2026-12-16. Question: the composer has per-session ArrowUp recall from
`prompt_history` and receives the agent's own slash commands and skills, but the operator
has no reusable named prompts. Can Kabmo keep a personal/workspace snippet library with
variables, inserted from the composer, without colliding with agent slash commands?

Status: **partial** — schema, template renderer, CRUD/import-export routes and settings UI landed; composer trigger insertion is owed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Prompt recall | `src/server/lib/chat/prompt-history.server.ts`, table `prompt_history` | records prompts typed at the agent route; ArrowUp/ArrowDown list per session or merged; newest first, deduped, capped |
| Composer triggers | `src/shared/lib/chat/composer/trigger.ts`, `src/client/hooks/chat/composer/index.ts` | `/` commands (agent's own via `get_available_commands`, skills), `@` files/agents, `@harness:` models |
| Commands settings | Settings → Commands, `src/server/routes/settings/commands.ts` | reads/writes `.omp/commands` files that omp loads |
| Skills | Settings → Skills, `kabmo-omp` skill discovery | OMP skill packages; not a prompt snippet store |
| Session UI state | `src/shared/lib/workspace/session-state/store.ts` | per-session UI blob, not the right home for a durable personal library |

There is no snippet table, no variable expansion, and no UI for managing reusable prompts.
Prompt history is automatic and session-scoped/merged but cannot be named, edited,
parameterised or scoped to a workspace.

## 2. Proposed product shape

- **A prompt library** with two scopes: `user` (every workspace) and `workspace` (one
  registered folder). Each snippet: `name`, `description?`, `body`, optional `tags`,
  optional `model`/`harness` hint (not auto-applied in v1 unless explicit).
- **Variables** in a small, explicit grammar, e.g. `{{file}}`, `{{selection}}`,
  `{{workspace}}`, `{{branch}}`, `{{date}}` and user-defined `{{input:label}}`:
  - resolution happens at insert time in the composer with a preview; an unknown variable
    stays literal and a missing file/selection appends nothing rather than inventing text.
  - `{{selection}}` only exists when the editor has a text selection (pass it through the
    composer's existing editor context); with no selection the composer asks or leaves the
    token visible — never sends an empty placeholder silently.
- **Insertion**: a composer trigger that cannot collide with the agent's `/` commands.
  Option `#name` or `/snip` is decided after checking the trigger grammar in
  `shared/lib/chat/composer/trigger.ts`; the picker should use the existing
  `common/search-select`/composer popup pattern, support search and scope grouping, and
  insert the resolved body at the cursor.
- **Management UI**: Settings → Chats (or a Snippets section) with list/detail editor,
  scope switch, variable preview, and a "try in new chat" action. On phone, the editor
  uses the same Settings shell as Commands/Skills.
- **Import/export** as JSON (names + bodies + scope), with validation and a duplicate
  policy (keep both / rename / replace) stated in the UI.

## 3. Data and server design

- Table `prompt_snippets { id, account_id?, scope: 'user'|'workspace', folder_id?,
  name, description, body, created_at, updated_at }` with a uniqueness rule per scope+name
  returning a 409 sentence. When UI auth is on, rows follow the account boundary; workspace
  rows follow the folder's owner.
- Routes under `/api/settings/snippets` (loader GET, action POST/PUT/DELETE) following the
  route-module shape. Validation caps body size (e.g. 64 KB, stated in the error) and
  rejects empty name/body.
- Pure helper `src/shared/lib/chat/snippets/template.ts` for parsing variables and
  rendering, with tests; it must not evaluate arbitrary JS — only whitelisted tokens.
- Do not reuse `prompt_history`: recall is automatic and deleting history would destroy
  the library. A snippet can optionally be created from a sent prompt ("Save as snippet")
  as a UI affordance only.

## 4. Risks and non-goals

- **Secret leakage**: snippets may contain internal process text; the settings bootstrap
  must not inject the full library, and export warns it contains prompt text. Do not index
  snippet bodies into any transcript search.
- **Trigger collision**: the composer already uses `/` for agent commands and skills and
  `@` for files/agents. The chosen trigger must be checked against all agent command lists
  and existing tests; if no safe single-character trigger exists, a named `/snippet` row
  inside the command popup with a distinct group may be safer than a new sigil.
- **Context mismatch**: a snippet written for one harness/agent may contain its own slash
  commands; do not translate them. The preview shows the raw body before insertion.
- **Non-goals**: shared team libraries, conditional logic/branching, executing snippets as
  scripts, automatic prompt optimisation.

## 5. Verification plan

1. Template tests: no variables, all built-ins, repeated variable, unknown token literal,
   `{{input:label}}` prompt flow, `{{selection}}` missing, braces in code fences not
   consumed accidentally.
2. Route tests: create/list/update/delete, per-scope duplicate 409, empty/oversized body
   refusal, scope containment for workspace snippets, account isolation with auth on.
3. Composer tests: trigger detection does not break `/command`, `@file` or `@harness:`
   completion; insertion replaces only the trigger token and keeps attachments; mobile
   insertion path.
4. UI smoke desktop + phone: create, edit, variable prompt, insert, send; export/import
   round trip with duplicate policy.

## 6. Recommendation

Ship a small durable snippet store with explicit variable expansion and a safe insertion
trigger, kept separate from `prompt_history` and agent slash commands. Defer sharing,
conditional logic and model auto-selection.
