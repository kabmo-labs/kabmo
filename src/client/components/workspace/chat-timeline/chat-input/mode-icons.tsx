/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The one mapping from a mode row to the glyph that stands for it.
 *
 * Harnesses publish permission levels through the same `mode` selector under
 * different spellings (`acceptEdits` / `accept-edits` / `accept_edits`,
 * `auto-edit`, `workspace-write`), so an icon keyed on the RAW value would
 * cover one adapter and miss the next. Rows are classified into the four
 * permission tiers by NAME first (the label is what a reader is being told),
 * then by value, and only then fall back.
 *
 * `plan` and `build` are checked before the permission words because both also
 * appear inside access ladders (`claude`'s Plan, `zcode`'s build), and a plan
 * row drawn with the "auto" shield would be a different claim than its label.
 *
 * The narrow composer shows this glyph ALONE (`AccessDropdown` iconOnly), so a
 * row without a distinctive icon would leave the trigger saying "lock" for
 * every access level — the defect this module exists to prevent.
 */

import {
  ClipboardList,
  Hammer,
  Layers,
  LockKeyhole,
  PencilLine,
  ShieldCheck,
  ShieldOff,
} from 'lucide-preact';

export type ComposerModeIconKind =
  | 'ask'
  | 'edit'
  | 'auto'
  | 'bypass'
  | 'plan'
  | 'build'
  | 'workflow';

/** A mode selector row; `name` is the human label, `value` the agent's id. */
export interface ComposerModeChoice {
  value: string;
  name?: string;
}

/** Which control is drawing the row. Session mode only distinguishes plan/build. */
export type ComposerModeSurface = 'access' | 'session';

const ICONS = {
  ask: LockKeyhole,
  edit: PencilLine,
  auto: ShieldCheck,
  bypass: ShieldOff,
  plan: ClipboardList,
  build: Hammer,
  workflow: Layers,
} satisfies Record<ComposerModeIconKind, typeof LockKeyhole>;

/**
 * The tier a single spelling names, or null when it names none.
 *
 * Order is load-bearing: `dont-ask` must reach bypass before `ask`, and
 * `auto-accept` must reach auto before `accept` could read as an edit tier.
 */
function kindForSpelling(text: string): ComposerModeIconKind | null {
  if (text === 'plan' || text === 'planmode') return 'plan';
  if (text === 'build' || text === 'buildmode') return 'build';
  // Kabmo's own `write` tier is labelled "Minimal"; its value has no edit word.
  if (text === 'write') return 'edit';
  if (/bypass|yolo|dontask|fullaccess|danger|unrestricted/.test(text)) return 'bypass';
  if (/acceptedit|autoedit|workspacewrite|edit$/.test(text)) return 'edit';
  if (/auto|agent|guard|review/.test(text)) return 'auto';
  if (/manual|ask|readonly|default|permission/.test(text)) return 'ask';
  return null;
}

/**
 * Classify a row for the control that draws it.
 *
 * `session`: only plan/build are permission-shaped; every other workflow value
 * (`architect`, `Sisyphus`, cursor's `Agent`/`Ask`, `omp-acp`'s `Default`) is
 * a workflow row and keeps the layers glyph, so it cannot be mistaken for the
 * Access Control chip beside it.
 */
export function composerModeIconKind(
  choice: ComposerModeChoice,
  surface: ComposerModeSurface = 'access',
): ComposerModeIconKind {
  for (const spelling of [choice.name, choice.value]) {
    if (!spelling) continue;
    // Lowercased and punctuation-free, so `acceptEdits` and `accept_edits` agree.
    const kind = kindForSpelling(spelling.toLowerCase().replace(/[^a-z0-9]/g, ''));
    if (!kind) continue;
    if (surface === 'session' && kind !== 'plan' && kind !== 'build') continue;
    return kind;
  }
  return surface === 'session' ? 'workflow' : 'ask';
}

export interface ComposerModeIconProps {
  kind: ComposerModeIconKind;
  size?: number;
  className?: string;
}

/** Draws the glyph for a classified row; decorative, the label carries meaning. */
export function ComposerModeIcon({ kind, size = 12, className = 'text-ink/60' }: ComposerModeIconProps) {
  const Icon = ICONS[kind];
  // `data-mode-icon` is the stable hook the tests assert on; lucide's own class
  // names are implementation detail.
  const props = {
    size,
    className,
    'aria-hidden': 'true' as const,
    'data-mode-icon': kind,
  };
  return <Icon {...props} />;
}
