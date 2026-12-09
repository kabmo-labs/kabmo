/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The vocabulary of "navigate to this identifier", shared by the editor and
 * the server that resolves it.
 *
 * A location is LINE + COLUMN, never a document offset: the answer comes from a
 * file the editor may have edited since its last save, and an offset into a
 * different revision is a different place. Line and column are what the outline
 * already speaks and what `setLineReveal` already consumes, so a definition row
 * and an outline row land through one code path.
 */

import type { OutlineKind } from '@/shared/lib/code/outline/types';

/** A click that asked for the identifier under the pointer. */
export interface NavClickRequest {
  /** 1-based line. */
  line: number;
  /** 1-based column. */
  column: number;
  /** Viewport coordinates of the pointer, for the menu's anchor. */
  x: number;
  y: number;
}

/** One place an identifier is declared. */
export interface NavLocation {
  /** Workspace-relative path, the shape every editor surface uses. */
  path: string;
  /** 1-based line of the declaration. */
  line: number;
  /** 1-based column where the NAME starts. */
  column: number;
  /** Length of the name, so the jump selects the identifier itself. */
  length: number;
  kind: OutlineKind;
}

/** The file a name was imported from, when the click was on an import. */
export interface NavModule {
  /** The specifier exactly as the source wrote it. */
  specifier: string;
  /** The resolved file, workspace-relative; null when the specifier is a directory. */
  path: string | null;
}

/**
 * What the server answers for one click.
 *
 * `implementations` is a CAPABILITY flag, not a result: listing them costs a
 * workspace-wide ripgrep, so the menu offers the row only for languages whose
 * syntax names an implementation and fetches the list when it is asked for.
 */
export interface NavSymbolResult {
  /** The last segment of the chain, used as the menu's title. */
  identifier: string;
  /** The whole chain the pointer was on, outermost first. */
  chain: string[];
  /** Shiki language id the resolving adapter was chosen by. */
  language: string;
  definitions: NavLocation[];
  module: NavModule | null;
  /** Whether the language names implementations at all. */
  implementations: boolean;
  /**
   * The kind of the first declaration, so the menu knows whether an
   * implementation list is meaningful: a function has none, an interface or a
   * class does.
   */
  kind: OutlineKind | null;
  /**
   * The type that encloses the primary definition, for a member.
   *
   * `run` inside `interface Handler` is implemented by every class that
   * implements `Handler`; the search needs the TYPE, not the method name, and
   * this is where the server says which one.
   */
  enclosing: string | null;
}

/** The answer to "list the implementations of this name". */
export interface NavImplementationResult {
  supported: boolean;
  locations: NavLocation[];
}

/** Every non-declaration occurrence of a name, for the menu's References list. */
export interface NavReferencesResult {
  locations: NavLocation[];
}
