/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * omp agent event surface types shared by useOmpAgent, Kabmo timeline
 * and the extension-dialog renderer. Kept separate so the hook file stays under
 * the repo's per-file size ceiling.
 */

import type { ChatMessageData } from './chat';
import type { ApprovalMode } from '@kabmo-labs/kabmo-omp/access-mode';

/** One frame of the live agent event stream (WebSocket or SSE). */
export interface OmpAgentEvent {
  type: string;
  [key: string]: unknown;
}

/** One retry omp announced on `auto_retry_start` — a transient provider error
 *  (rate limit, outage, quota wall) it is replaying by itself. */
export interface ProviderRetryInfo {
  /** 1-based retry number within the run's retry budget. */
  attempt?: number;
  /** The budget (`retry.maxRetries`), absent when omp does not report one. */
  maxAttempts?: number;
  /** The wait omp takes before this attempt, in ms. */
  delayMs?: number;
  /** The provider's own message for the failed attempt. */
  errorMessage?: string;
}

/** Callbacks the timeline hands to useOmpAgent; every frame the stream folds
 *  into ChatMessageData lands on one of these. */
export interface OmpAgentCallbacks {
  onAgentStart?: () => void;
  /** A single turn inside the run began (multi-turn runs emit several). */
  onTurnStart?: () => void;
  onMessageUpdate?: (msg: ChatMessageData) => void;
  onMessageEnd?: (msg: ChatMessageData) => void;
  onAgentEnd?: (info: { errorMessage?: string; message?: string }) => void;
  onPromptError?: (errorMessage: string) => void;
  /** The dispatched prompt ran no agent turn: omp executed a built-in slash
   *  command itself (ack `agentInvoked:false`, e.g. /usage, /compact). No
   *  agent_start/agent_end follows, so the timeline must clear the optimistic
   *  generating state here or the AI placeholder spins forever. */
  onPromptSettled?: () => void;
  /** Output of a built-in slash command omp executed on the prompt path
   *  (`command_output` frame — /usage, /model, /compact result, …). Lives only
   *  on the live stream: it never enters get_state.messages or the session
   *  JSONL, so the timeline must render it from this frame or it is lost. */
  onCommandOutput?: (text: string) => void;
  /** omp changed the session's display title (auto-generation, /rename, or an
   *  RPC set_session_name). The frame is the only push signal for it — the
   *  sidebar reads titles from the session file, which the 256-byte slot write
   *  updates without changing the scan cache's mtime key — so consumers must
   *  revalidate the session list from here. */
  onSessionTitleChanged?: (title: string) => void;
  onNotice?: (level: string, message: string) => void;
  onConnected?: () => void;
  /** Mount-time probe found the session mid-run → the stream was reattached
   *  and the UI should resume its generating state. */
  onResumeStream?: () => void;
  /** Ask/approval dialog diminta omp — blocking sampai di-respond. */
  onExtensionUiRequest?: (request: IncomingExtensionUiRequest) => void;
  /** User-message turn delivered by omp (queued steer/follow-up picked up). */
  onQueuedMessageDelivered?: (text: string) => void;
  /** omp applied a model change (set_model). The frame carries no payload, so
   *  consumers should re-read session metadata to refresh the displayed model. */
  onModelChanged?: () => void;
  /** Live activity phrase for the generating indicator ("Editing app/x.ts"),
   *  derived from the tool call or assistant phase the stream is on. */
  onActivity?: (verb: string) => void;
  /** omp is replaying a transient provider error (rate limit, outage, quota
   *  wall) — `auto_retry_start`. Called once per retry SAGA (the frame's
   *  `attempt === 1`), because the run stays open across the retries and the
   *  timeline would otherwise show ten rows for one stall. */
  onProviderRetry?: (info: ProviderRetryInfo) => void;
}

export interface OmpAgentState {
  isGenerating: boolean;
  connected: boolean;
  error: string | null; paused?: boolean;
}

/**
 * An attached image payload accepted by every prompt-bearing RPC command.
 * `type` is part of omp's `ImageContent` contract and is REQUIRED: omp's
 * history encoder (`pi-ai/src/dialect/history.ts`) and its text fallback
 * (`pi-ai/src/dialect/rendering.ts`) both select blocks by `type === "image"`,
 * so a payload without it is dropped from the model's context.
 */
export interface AgentImage {
  type: 'image';
  data: string;
  mimeType: string;
}

/**
 * Outcome of one prompt dispatch attempt.
 *
 * `ok: false` with `busy: true` is the one case a caller must act on: omp
 * REFUSED the prompt because a turn is still streaming, so nothing was
 * delivered and the caller may queue the message and re-send it when the run
 * ends. Every other failure (`ok: false, busy: false`) may have been accepted
 * already — a timed-out ack, a transport error — and must never be resent
 * automatically. A bare boolean could not tell the two apart, which is how a
 * mid-turn prompt was silently dropped.
 */
export interface PromptDispatchResult {
  ok: boolean;
  /** True only when the server reported omp's typed mid-turn refusal. */
  busy: boolean;
  /** Server-supplied reason, when one was returned. */
  error?: string;
  /** The command was SENT but its outcome is unknown — omp queues a steer
   *  before it parks on a blocking dialog, so an unacknowledged steer may well
   *  be running. Reported as a warning, never as a failure: calling it one
   *  would tell the user their message was lost when it was not. */
  uncertain?: boolean;
}

/** The composer picks a spawn carries. Declared once so the sender, the handle
 *  and the tests cannot drift. */
export interface SpawnOptions {
  model?: { provider: string; modelId: string } | null;
  thinkingLevel?: string | null;
  accessMode?: ApprovalMode;
  /** Plan/goal picks made on a pending view. A brand-new session has no
   *  transcript to restore them from, so they ride the spawn environment. */
  modes?: { plan: boolean; goal: boolean } | null;
  /**
   * The ACP mode id the composer picked on a pending chat. ACP applies modes as
   * a config write right after `session/new`, so this travels with the spawn
   * rather than as an environment value.
   */
  sessionMode?: string | null;
  /**
   * Which harness runs the chat. A SPAWN property — it decides the transport,
   * the model list and every capability the panels can show — so it can only be
   * chosen on a chat with no transcript. Absent means omp's RPC mode.
   */
  harness?: string | null;
}

/** What a spawn answers: omp's own session id, and the model the child
 *  resolved (which can differ from the one asked for). */
export interface SpawnedSession {
  sessionId: string;
  model: { provider: string; modelId: string } | null;
  /**
   * The harness the SERVER actually spawned on. The ACP branch answers its own
   * id; the omp branch omits the field, which means the RPC default. Read rather
   * than assumed from the request, so a harness the server refused cannot be
   * reported as the one running.
   */
  harness?: string | null;
}

/**
 * Outcome of a brand-new session spawn.
 *
 * A refusal travels with the server's own reason. The caller must report it —
 * falling through to the simulated stream told the operator an agent had
 * answered when nothing had started at all.
 */
export type SpawnPromptResult =
  | { ok: true; session: SpawnedSession }
  /**
   * `code` is the server's own discriminator when there is one. `mock_mode`
   * means there is no agent process to start ON PURPOSE — the caller must take
   * the simulated path instead of reporting a failure the operator cannot act
   * on. Every other failure is reported.
   */
  | { ok: false; error: string; code?: string };

/** Command surface returned by useOmpAgent — the live omp session handle the
 *  chat timeline drives. */
export interface OmpAgentHandle extends OmpAgentState {
  /** Send a prompt to an already-spawned session (warms the process up first).
   *  `accessMode` rides the warmup + prompt bodies: omp has no RPC to change its
   *  tool-approval mode, so the CLI `--approval-mode` flag is applied at spawn
   *  time and the server reconciles an idle session by respawning it.
   *
   *  `sessionId` pins the delivery to the session the prompt was typed in. The
   *  send path awaits prompt assembly before it dispatches, and the URL can move
   *  to another chat in that window; without this argument the prompt left
   *  against whatever chat happened to be on screen afterwards. */
  sendPrompt: (
    message: string,
    images?: AgentImage[],
    options?: { accessMode?: ApprovalMode },
    sessionId?: string,
  ) => Promise<PromptDispatchResult>;
  /** Spawn a brand-new omp session and send its first prompt; resolves with the
   *  adopted session or the server's refusal reason. */
  sendNewPrompt: (
    message: string,
    cwd: string,
    images?: AgentImage[],
    composerOptions?: SpawnOptions,
    /** Runs after the id exists and before the prompt is dispatched — where an
     *  armed goal is started, so the prompt IS its first turn. Resolves true
     *  when it consumed the prompt (an interview renders its own). */
    beforePrompt?: (sessionId: string) => Promise<boolean>,
  ) => Promise<SpawnPromptResult>;
  /** Steer the running agent: deliver the message INTO the turn in flight
   *  (omp's `steer` RPC). The run continues; the model sees the message inside
   *  the same turn and answers it there.
   *
   *  This replaced `abort_and_prompt`, which CANCELS the turn and starts a new
   *  one — "Send Now (Steering)" on a queued row threw away the answer the user
   *  was watching. Measured on omp 18.8.3: `steer` produced one `agent_start`
   *  and one `agent_end` with the steer answered in the same run, while
   *  `abort_and_prompt` produced two of each.
   *
   *  Resolves with a reason instead of a bare boolean: a steer that did not go
   *  out has to SAY so. The composer is cleared before the await (the draft is
   *  restored on failure), so a silent failure looked like a delivered message.
   *
   *  Two of omp's answers are not failures of the child. A pending ask/approval
   *  dialog parks omp's command loop, so the server refuses up front
   *  (`session_blocked_on_dialog`) rather than hanging the request; a bounded
   *  ack (`rpc_command_timeout`) means the message was QUEUED but the ack was
   *  held — it still runs, so the caller must not treat it as lost. */
  steerOmpRun: (message: string, images?: AgentImage[], sessionId?: string) => Promise<PromptDispatchResult>;
  abort: () => Promise<void>; setPaused: (paused: boolean) => Promise<{ ok: boolean; error?: string }>;
  /** `sessionId` pins the write to the session the composer was showing when
   *  the user made the pick (a send can outlive its switch). */
  setModel: (provider: string, modelId: string, sessionId?: string) => Promise<void>;
  setThinkingLevel: (level: string, sessionId?: string) => Promise<void>;
  /** Answer an ask/approval dialog, releasing omp's blocking tool call.
   *  `answers` is the grouped ask's reply: one entry per question, in order. */
  respondToExtensionUi: (
    request: ExtensionUiDialogRequest,
    response: ExtensionDialogResponse,
  ) => Promise<void>;
  disconnect: () => void;
}

/** Frame `extension_ui_request` dari omp (ask dialog, approval, OAuth). */
export type ExtensionUiDialogMethod = 'select' | 'confirm' | 'input' | 'editor' | 'ask' | 'form';

/** One question inside a grouped `ask` request (omp's `AskQuestion`). */
export interface ExtensionAskQuestion {
  id: string;
  question: string;
  options: { label: string; description?: string }[];
  header?: string;
  /** Allow several options to be selected at once. */
  multi?: boolean;
  /** Index into `options` omp marks as the recommended choice. */
  recommended?: number;
}

export interface ExtensionUiDialogRequest {
  type: 'extension_ui_request';
  id: string;
  method: ExtensionUiDialogMethod;
  /** The dialog's question. Absent on a `form` frame, which carries `html`. */
  title?: string;
  /** The tool call a dialog belongs to: an ACP elicitation, or an RPC tool
   *  approval (omp 19.7.1 names the gated call). */
  toolCallId?: string;
  /** On an RPC tool approval of a call dispatched from an eval cell or a `bash`
   *  tool command: the id of that enclosing call. */
  parentToolCallId?: string;
  options?: string[];
  /** Ids parallel to `options`, when the producer has them (ACP permission
   *  requests). The dialog answers with the id, never the label. */
  optionIds?: string[];
  optionDetails?: { description?: string }[];
  message?: string;
  placeholder?: string;
  prefill?: string;
  timeout?: number;
  /**
   * Mask what is typed. omp 18.14.0 added it to `ctx.ui.input({ secret: true })`
   * and forwards it on this frame; a client that ignores it draws a password as
   * plain text. Present only on `method: "input"`.
   */
  secret?: boolean;
  /**
   * RPC `select` fields describing a MULTI-select control (omp 18.18.3's
   * per-field walk). `selectionMarker: "checkbox"` says the rows toggle instead
   * of answering, and `checkedIndices` is authoritative for what is currently
   * ticked after each re-ask.
   */
  selectionMarker?: 'radio' | 'checkbox';
  checkedIndices?: number[];
  markableCount?: number;
  /**
   * omp 19.5.1 marks an RPC `select` raised for a PERMISSION with
   * `approval: true` (its own tool-approval gate), and leaves it off every
   * other dialog. When it arrives, this IS a gate: the dialog uses that fact
   * rather than guessing from the prompt's title, which a model-authored
   * question can also carry.
   */
  approval?: boolean;
  /**
   * omp 19.8.3 names the plan file on a PLAN-approval select (which also
   * carries `approval: true`), so hosts can open it for review. Its presence
   * separates a plan approval from a tool gate.
   */
  planFilePath?: string;
  /**
   * Present only on the GROUPED `ask` request, which omp sends after
   * `set_ask_dialog {enabled:true}`: every question of one `ask` tool call in a
   * single frame, answered by one `answers` response instead of one `select`
   * per question. Absent on every other method.
   */
  questions?: ExtensionAskQuestion[];
  /**
   * The whole HTML form of one `ui.formDialog` call, present only on
   * `method: "form"`. omp 19.1.0 made this the RPC host's form surface, so the
   * `ask` tool no longer walks its fields one dialog at a time: it sends the
   * same `html` the tool call carries and expects the submitted data back in
   * ONE `{ data }` response. `title` is absent — the form itself is the
   * question, which is why the card matches this frame by its HTML.
   */
  html?: string;
}

export type IncomingExtensionUiRequest =
  | ExtensionUiDialogRequest
  | { type: 'extension_ui_request'; id: string; method: 'cancel'; targetId: string }
  | { type: 'extension_ui_request'; id: string; method: 'notify'; message: string; notifyType?: 'info' | 'warning' | 'error' }
  | { type: 'extension_ui_request'; id: string; method: 'open_url'; url: string; launchUrl?: string; instructions?: string };

/** One answer to an extension dialog. `optionId` names the producer's own
 *  choice (ACP approvals); `value`/`confirmed`/`answers` are omp's shapes. */
export type ExtensionDialogResponse =
  | { value: string }
  | { confirmed: boolean }
  | { optionId: string }
  | { cancelled: true }
  /** Approve this gate AND every later permission request for the session. */
  | { approveAll: true }
  /** One `ask` answer per question, in question order (grouped ask mode). */
  | { answers: { id: string; selectedOptions: string[]; customInput?: string }[] }
  /**
   * A `form` frame's submitted values, by control `name`. omp validates the
   * object against the form it sent — an unknown key, a value no option
   * carries, or a missing required field is refused with the field named — so
   * this must carry exactly the controls' names and the values they offered.
   */
  | { data: Record<string, string | number | string[] | boolean> };
