# Workspace approval policies

Research, 2026-12-16. Question: approvals are per-session today — "approve all" for one
chat, and ACP "always allow" keys per session for one tool kind + command/path. Can an
operator define reusable, workspace-scoped rules ("allow `bun test` in this repo, deny
`rm -rf`, ask for everything else") that apply across new sessions and harnesses, without
weakening the gate?

Status: **partial** — fail-closed matcher, policy store/cache, CRUD/test routes, omp and ACP gate integration and settings UI landed; rule-id audit logging and dialog-based policy creation are owed (2026-12-17).

## 1. What exists today

| Piece | File | Job |
|---|---|---|
| Approval gate | `src/server/lib/omp/rpc/approval-all.ts`, `@kabmo-labs/kabmo-session/approval` | per-session approve-all flag in `session_approval_state`; auto-answers parked tool approvals |
| ACP permissions | `src/server/lib/harness/acp/permissions.ts` (and tests) | always-allow grants keyed by tool kind + command/path identity; table `acp_permission_grants`, schema in `src/server/lib/db/schema.ts` |
| Composer access | `src/client/hooks/chat/timeline/access-mode.ts`, `access-ladder.ts` | access modes `always-ask`/`yolo` etc., and agent-owned permission ladders classified into Access Control |
| Agent gate | `src/shared/lib/chat/omp/approval-gate.ts`, ask cards | renders permission requests; always-allow choice |
| Session delete | `src/server/lib/omp/session/delete.server.ts` | purges `acp_permission_grants` and approval state with the session |

Grant identities are deliberately conservative (a title-only key is marked and never
persisted). But there is no workspace-level rule list, no deny rule, no cross-session
memory, and no UI to inspect what has been auto-allowed. The only cross-session switch is
selecting `yolo`-style access at chat level.

## 2. Proposed model

A policy belongs to a workspace root (with optional repo sub-scope) and is evaluated on
the **server**, before forwarding a permission request to the client:

```
ApprovalRule {
  id, workspace_root, repo?,
  tool: string,            // normalized tool name from the harness adapter
  decision: 'allow' | 'deny' | 'ask',
  match: { kind: 'command' | 'path' | 'any', pattern: string },
  harness?: string,        // optional narrowing
  created_at, last_used_at, created_by
}
```

- **Precedence is explicit and fail-closed**: `deny` > `allow` > `ask` > default session
  behavior. Any ambiguity, parse failure or unsupported tool falls through to `ask`. A
  session-wide approve-all and a `yolo` access mode cannot override a workspace `deny`
  rule if the rule is evaluated first, or the UI must say so plainly — decide in Phase 0,
  but never let two controls silently contradict each other as the access-ladder work
  already fixed for ACP.
- **Scope**: rules match the command/path the agent actually asked for, using the same
  normalized identity the grant key uses. Path rules resolve inside the workspace root
  (symlinks included) like fs routes; an escaping path never matches an allow rule.
- **Questions are not permissions**: only tool permission requests (`session/request_
  permission`, omp approval gates) are evaluated. Ask-user dialogs and form elicitations
  never auto-answer.
- **Persistence**: new table `approval_policies`; rules survive across sessions, are
  visible and removable in Settings → Agent/Chats (or a project settings tab), and a
  grant made in a dialog can be saved as a rule only through an explicit checkbox naming
  the exact pattern ("Allow `git status` in this workspace"). Existing per-session grants
  remain until expiry/deletion; consider migrating them on user action, not silently.

## 3. Matching semantics (where security lives)

- **Command rules are not naive substring globs.** Decide between exact argv token match
  and a structured pattern (binary + allowed subcommand/flags); a rule `bun test` must not
  match `bun test; rm -rf /`, `bun test && curl …`, pipes, substitutions or env prefixes
  unless the pattern grammar explicitly handles them. Use the shared command tokenizer
  that the change journal already has (`src/server/lib/changes/classify-tokenize.ts`) as
  a starting point, and fail closed on opaque shell syntax.
- **Paths** are canonicalized and checked for containment; globs in paths match inside the
  root only. Delete/rename/move operations name both paths.
- **Tool identity**: rules bind to normalized tool names (aliases already normalized by
  the harness adapter); an unknown/vendor tool never matches an allow rule.
- **Audit**: every policy decision records which rule id applied in the approval event /
  change journal note so a user can answer "why was this approved?".

## 4. UI

- Approval dialog gains an optional "Always allow this in <workspace>" that opens the
  rule preview, showing the exact normalized pattern and precedence. Deny action can
  create a `deny` rule from the same place.
- Settings project/agent page: policy table per workspace with enable toggle, pattern,
  decision, last used, delete. A test field shows whether a sample command/path would be
  allowed/denied/asked (pure matcher, no run).
- Phone: same dialog and list in the Settings shell; no desktop-only policy editor.

## 5. Risks and non-goals

- **Shell bypass**: aliases, functions, subshells, env prefixes, `xargs`, scripts written
  then executed. Phase 0 must define what patterns cover; anything not provably matched
  asks. Document that this is a convenience gate, not a sandbox.
- **Deny is not enforcement against the OS**: an agent with `yolo` or an ACP adapter that
  does not raise approvals bypasses Kabmo entirely — the UI must keep saying which
  harnesses gate tools (existing `HarnessDescriptor.approvals` fact).
- **Policy drift across accounts**: when UI auth is on, policies follow the account/workspace
  owner like folders; never let one account's rule apply to another's workspace.
- **Non-goals**: per-user role permissions, network sandboxing, containerised execution.

## 6. Verification plan

1. Pure matcher tests: exact command allow, extra args denied unless pattern allows,
   shell operators/pipes/substitution ask, env prefix ask, path containment and symlink
   escape deny, opaque shell syntax ask, precedence deny > allow > ask, unknown tool ask.
2. Route/DB tests: CRUD, duplicate conflict, workspace root validation, deletion removes
   only its rules, account isolation with auth on.
3. Integration with fake approval frames (omp and ACP): allow rule auto-answers once and is
   logged; deny refuses with the policy reason; ask still reaches the client; questions
   are never auto-answered.
4. UI smoke desktop + phone: create from dialog, see rule in settings, test matcher,
   remove; confirm existing per-session approve-all still works.

## 7. Recommendation

Build server-evaluated workspace rules with fail-closed structured matching, starting with
exact command/path rules and explicit deny precedence. Keep questions untouched and make
the harness-gating limits visible. Phase 2: pattern syntax and rule migration.
