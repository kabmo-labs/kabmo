/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * What Kabmo advertises as an ACP client at `initialize`.
 *
 * v2 removed the client fs and terminal execution APIs, so its `capabilities`
 * carries only `elicitation`; the hybrid request in `client-initialize.ts`
 * carries both field sets so a v1 peer still sees this object while a v2 peer
 * reads the v2 half.
 *
 * Every entry here is a promise the client answers itself, so the list is
 * narrower than the protocol: an advertised capability the client cannot serve
 * makes the agent park a turn on a call nobody answers (the failure mode
 * `session-requests.ts` exists to prevent).
 *
 *  - **fs** — `client-fs.ts` implements both methods against the session's
 *    workspace, so an agent that reads or writes through the client reaches the
 *    same files the user's editor is looking at.
 *  - **session.notices** — `AcpFrameMapper` already renders `notice` updates as
 *    notices; without the advertisement a spec-compliant agent had to model them
 *    as conversation text instead.
 *  - **elicitation.form** — `session-elicitations.ts` parks the request, and the
 *    ask card draws it (`client/elicitations.ts` maps the JSON Schema). URL
 *    mode stays absent: there is no secure out-of-band browser surface.
 *
 * Deliberately absent, each for a measured reason:
 *
 *  - `terminal` — this client has no bridge that surfaces an ACP terminal's
 *    output in the timeline, and advertising it would route an agent's shell
 *    work through a terminal the user cannot see.
 *  - `auth.terminal` — Kabmo does not reproduce the agent's launch line in an
 *    interactive terminal for login.
 *  - `session.configOptions.boolean` — the selector UI is select-only.
 *
 * `session.compaction` IS advertised: the frame mapper turns a compaction into a
 * notice, which is the surface the timeline already has, so an agent may report
 * one instead of falling back to modelling it as conversation text.
 *
 * `session.plan` and `subagents` are advertised because both now have a
 * consumer: `plan`/`plan_update` feed the Todos panel, and `subagents.ts` +
 * `subagent-frames.ts` track and draw each child the parent announces. The
 * subagents RFD forbids a v1 agent from sending `subagent_update` unless the
 * client advertised it, so the handlers were unreachable before this entry.
 */
export const KABMO_CLIENT_CAPABILITIES = {
  fs: { readTextFile: true, writeTextFile: true },
  session: { notices: {}, compaction: {}, plan: {} },
  subagents: {},
  elicitation: { form: {} },
} as const;

/** The v2 capability object: fs/terminal were removed there, elicitation was not. */
export const KABMO_V2_CLIENT_CAPABILITIES = {
  elicitation: { form: {} },
} as const;

/** The latest protocol major this client sends; it also speaks v1. */
export const ACP_PROTOCOL_VERSION = 2;

/** Every major this client implements. */
export const ACP_SUPPORTED_VERSIONS = [1, 2] as const;

/**
 * Refuse an `initialize` answer this client cannot speak.
 *
 * Kabmo implements v1 and v2 side by side; a v1-only agent answers 1 and a v2
 * agent answers 2. Anything else is a connection this client cannot parse.
 */
export function assertProtocolVersion(result: { protocolVersion?: unknown; agentInfo?: { name?: string; title?: string } }): void {
  if (result.protocolVersion === 1 || result.protocolVersion === 2) return;
  const agent = result.agentInfo?.title ?? result.agentInfo?.name ?? 'The agent';
  throw new Error(
    `${agent} speaks ACP v${String(result.protocolVersion)}; Kabmo supports v1 and v2`,
  );
}
