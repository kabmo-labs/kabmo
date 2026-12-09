/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The ⌘/Ctrl + click menu: where the identifier is declared, the module that
 * introduced it, and the declarations that implement it.
 *
 * Anchored at the POINTER through `AnchoredMenu` (the same portal every other
 * menu uses), so it flips and clamps against the viewport instead of running
 * off the bottom of the editor. The implementation row is a lazy action: the
 * list costs a workspace-wide ripgrep, and a menu that waited for it would make
 * every click pay for a question most clicks never ask.
 *
 * An empty answer still draws the menu, with the identifier as its title and a
 * sentence saying where it looked. A silent menu on a real click is the one
 * outcome the feature cannot afford.
 */

import { AnchoredMenu } from '@/client/components/common/anchored-menu';
import { OutlineKindIcon } from '@/client/components/common/outline-kind-icon';
import { implementationTarget } from '@/shared/lib/code/nav/identifier';
import type { SymbolNavState } from '@/client/hooks/editor/use-symbol-nav';
import type { NavLocation } from '@/shared/lib/code/nav/types';

interface SymbolNavMenuProps {
  state: SymbolNavState;
}

function LocationRow({ location, onPick }: { location: NavLocation; onPick: () => void }) {
  const name = location.path.split('/').pop() ?? location.path;
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onPick}
      className="w-full text-left px-3 py-1.5 hover:bg-ink/5 transition-colors cursor-pointer flex items-center gap-2"
    >
      <OutlineKindIcon kind={location.kind} />
      <span className="truncate font-medium">{name}:{location.line}</span>
      <span className="truncate text-ink/45 ml-auto pl-2">{location.path}</span>
    </button>
  );
}

/** A use of the symbol: the mark says "reference", not a declaration kind. */
function ReferenceRow({ location, onPick }: { location: NavLocation; onPick: () => void }) {
  const name = location.path.split('/').pop() ?? location.path;
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onPick}
      className="w-full text-left px-3 py-1.5 hover:bg-ink/5 transition-colors cursor-pointer flex items-center gap-2"
    >
      <span aria-hidden="true" className="flex-shrink-0 text-ink/45">↳</span>
      <span className="truncate font-medium">{name}:{location.line}</span>
      <span className="truncate text-ink/45 ml-auto pl-2">{location.path}</span>
    </button>
  );
}

export function SymbolNavMenu({ state }: SymbolNavMenuProps) {
  const { request, result, loading, error, implementations } = state;
  if (!request) return null;

  const anchor = { top: request.y, right: request.x, bottom: request.y, left: request.x };
  const title = result?.identifier ?? 'Symbol';
  const language = result?.language ?? '';

  return (
    <AnchoredMenu
      anchor={anchor}
      align="start"
      role="menu"
      ariaLabel={`Definition of ${title}`}
      className="w-[min(28rem,calc(100vw-1rem))] bg-paper border border-ink/15 rounded-lg shadow-xl py-1 text-xs text-ink font-sans"
      onClose={state.close}
    >
      <div className="px-3 pb-1.5 pt-1 border-b border-ink/10 flex items-baseline gap-2">
        <span className="font-semibold truncate">{title}</span>
        <span className="text-ink/40 uppercase tracking-wider text-[10px]">{language}</span>
      </div>

      {loading ? (
        <p className="px-3 py-2 text-ink/55">Resolving…</p>
      ) : null}
      {error ? <p className="px-3 py-2 text-ink/70">{error}</p> : null}

      {result ? (
        <>
          {result.definitions.map((location) => (
            <LocationRow
              key={`${location.path}:${location.line}:${location.column}`}
              location={location}
              onPick={() => state.jump(location)}
            />
          ))}

          {result.module?.path ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => state.openModule(result.module!.path!)}
              className="w-full text-left px-3 py-1.5 hover:bg-ink/5 transition-colors cursor-pointer flex items-center gap-2"
            >
              <OutlineKindIcon kind="module" />
              <span className="truncate">Open module</span>
              <span className="truncate text-ink/45 ml-auto pl-2">{result.module.specifier}</span>
            </button>
          ) : null}

          {result.implementations && implementationTarget(result) ? (
            implementations.loading ? (
              <p className="px-3 py-2 text-ink/55">Searching implementations…</p>
            ) : implementations.error ? (
              <p className="px-3 py-2 text-ink/70">{implementations.error}</p>
            ) : implementations.result && implementations.result.locations.length > 0 ? (
              <>
                <p className="px-3 pt-1.5 pb-0.5 text-ink/40 uppercase tracking-wider text-[10px]">Implementations</p>
                {implementations.result.locations.map((location) => (
                  <LocationRow
                    key={`impl:${location.path}:${location.line}:${location.column}`}
                    location={location}
                    onPick={() => state.jump(location)}
                  />
                ))}
              </>
            ) : implementations.result ? (
              <p className="px-3 py-2 text-ink/55">No implementations found.</p>
            ) : null
          ) : null}

          {result.definitions.length === 0 && !result.module && !loading ? (
            <p className="px-3 py-2 text-ink/55">No declaration in this file or its imports.</p>
          ) : null}

          {/* Every other place the name is written. A declaration list alone
              answered "only one" for a function that is called from elsewhere. */}
          {state.references.loading ? (
            <p className="px-3 py-2 text-ink/55">Searching references…</p>
          ) : state.references.error ? (
            <p className="px-3 py-2 text-ink/70">{state.references.error}</p>
          ) : state.references.result && state.references.result.locations.length > 0 ? (
            <>
              <p className="px-3 pt-1.5 pb-0.5 text-ink/40 uppercase tracking-wider text-[10px]">
                References ({state.references.result.locations.length})
              </p>
              {state.references.result.locations.map((location) => (
                <ReferenceRow
                  key={`ref:${location.path}:${location.line}:${location.column}`}
                  location={location}
                  onPick={() => state.jump(location)}
                />
              ))}
            </>
          ) : null}
        </>
      ) : null}
    </AnchoredMenu>
  );
}
