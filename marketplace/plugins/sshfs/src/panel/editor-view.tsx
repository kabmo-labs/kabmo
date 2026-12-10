/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * A remote text file in a real editor.
 *
 * Three behaviours this file owns, each one a bug when dropped:
 *
 * - **A draft survives a tab switch, a panel close and a reload.** It lives in
 *   the host's draft map while the tab is open and in `localStorage` after
 *   that, so reopening the file offers the edit back instead of silently
 *   discarding it.
 * - **A draft that differs from the server asks first**: Keep / Discard /
 *   Cancel, because guessing either way loses work.
 * - **The language comes from the file name**, matched against CodeMirror's
 *   language catalog and loaded lazily — a 1.5 MB catalog is not evaluated
 *   until a file is opened.
 */

import { useEffect, useRef, useState } from 'preact/hooks';
import { useComposer } from '@kabmo-labs/kabmo-ui';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { LanguageDescription, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import { Button, Dialog, InlineError } from '@kabmo-labs/kabmo-ui/components';
import { displayPath } from '../paths';
import { fetchFile, writeFile } from './api';
import { askAgent } from './composer-prompt';
import { clearDraft, readDraft, writeDraft } from './storage';

export interface Draft {
  content: string;
  saved: string;
  mtimeMs: number | null;
  binary: boolean;
  loading: boolean;
  error: string | null;
}

export interface EditorViewProps {
  pluginId: string;
  mount: string;
  path: string;
  draft: Draft | undefined;
  onDraft: (patch: Partial<Draft>) => void;
  /** Drop the draft so the next render reloads it from the server. */
  onDiscard: () => void;
  /** Close this tab, used by a cancelled draft prompt. */
  onCloseTab: () => void;
}

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--theme-ink)',
    backgroundColor: 'var(--theme-paper)',
    fontSize: '12px',
  },
  '.cm-scroller': { fontFamily: 'var(--font-mono, ui-monospace, monospace)', lineHeight: '1.55' },
  '.cm-content': { padding: '6px 0' },
  '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--theme-ink-40, #888)', border: 'none' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--theme-ink) 4%, transparent)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'color-mix(in srgb, var(--theme-ink) 18%, transparent)',
  },
  '.cm-cursor': { borderLeftColor: 'var(--theme-ink)' },
  '.cm-panels': { backgroundColor: 'var(--theme-paper)', color: 'var(--theme-ink)' },
});

export function EditorViewPanel(props: EditorViewProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const language = useRef(new Compartment());
  const latest = useRef(props.draft);
  const loadedFor = useRef('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [conflict, setConflict] = useState<{ server: string; stored: string } | null>(null);
  const composer = useComposer();
  latest.current = props.draft;

  // Load once per file. `loadedFor` is claimed BEFORE the first `onDraft`, so
  // this effect cannot cancel its own load by changing the draft it depends on.
  useEffect(() => {
    const key = `${props.pluginId}:${props.mount}:${props.path}`;
    if (loadedFor.current === key) return;
    loadedFor.current = key;
    if (props.draft !== undefined) return;
    let cancelled = false;
    void (async () => {
      props.onDraft({ loading: true, error: null, content: '', saved: '', binary: false, mtimeMs: null });
      try {
        const payload = await fetchFile(props.pluginId, props.mount, props.path);
        if (cancelled) return;
        const binary = payload.binary || payload.bytes.includes(0);
        const content = binary ? '' : new TextDecoder().decode(payload.bytes);
        const stored = readDraft(props.mount, props.path);
        const base = { loading: false, binary, saved: content, mtimeMs: payload.mtimeMs, error: null };
        if (!binary && stored !== null && stored !== content) {
          props.onDraft({ ...base, content });
          setConflict({ server: content, stored });
        } else {
          props.onDraft({ ...base, content });
        }
      } catch (cause) {
        if (cancelled) return;
        props.onDraft({
          loading: false,
          binary: false,
          content: '',
          saved: '',
          error: cause instanceof Error ? cause.message : String(cause),
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.path, props.mount, props.pluginId, reload]);

  // Keep the local fallback in step with the text, so a closed panel (or a
  // reload) can offer the edit back. A saved file clears its draft.
  useEffect(() => {
    const draft = props.draft;
    if (!draft || draft.loading || draft.binary || conflict) return;
    const timer = setTimeout(() => {
      if (draft.content === draft.saved) clearDraft(props.mount, props.path);
      else writeDraft(props.mount, props.path, draft.content);
    }, 400);
    return () => clearTimeout(timer);
  }, [props.draft?.content, props.draft?.saved, props.draft?.loading, props.mount, props.path, conflict]);

  useEffect(() => {
    const draft = latest.current;
    if (!host.current || !draft || draft.loading || draft.binary || conflict) return;
    const state = EditorState.create({
      doc: draft.content,
      extensions: [
        lineNumbers(),
        history(),
        highlightSelectionMatches(),
        // Without a highlight style the parser produces no styled runs at all:
        // CodeMirror renders one text node per line and the file looks plain.
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          {
            key: 'Mod-s',
            preventDefault: true,
            run: () => {
              void save();
              return true;
            },
          },
        ]),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          props.onDraft({ content: update.state.doc.toString() });
        }),
        language.current.of([]),
        editorTheme,
      ],
    });
    const instance = new EditorView({ state, parent: host.current });
    view.current = instance;
    instance.focus();

    let live = true;
    const description = LanguageDescription.matchFilename(languages, props.path);
    void description?.load().then((support: Extension) => {
      if (!live || view.current !== instance) return;
      instance.dispatch({ effects: language.current.reconfigure(support) });
    });

    return () => {
      live = false;
      instance.destroy();
      view.current = null;
    };
  }, [props.path, props.mount, props.pluginId, latest.current?.loading, latest.current?.binary, conflict]);

  const save = async () => {
    const draft = latest.current;
    if (!draft || draft.binary) return;
    setSaving(true);
    setError(null);
    try {
      await writeFile(props.pluginId, props.mount, props.path, draft.content);
      clearDraft(props.mount, props.path);
      props.onDraft({ saved: draft.content });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  };

  const draft = props.draft;
  const dirty = draft !== undefined && !draft.binary && draft.content !== draft.saved;

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="flex min-h-10 flex-none flex-wrap items-center gap-1.5 border-b border-ink/10 px-2">
        <span class="min-w-0 flex-1 truncate font-mono text-[11px] text-ink/70">{displayPath(props.path)}</span>
        {dirty ? <span class="text-[10px] text-warning-text">unsaved</span> : null}
        <span class="font-mono text-[10px] text-ink/40">{draft?.content.split('\n').length ?? 0} lines</span>
        <Button size="xs" variant={dirty ? 'primary' : 'default'} disabled={saving || !dirty} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
        <Button
          size="xs"
          disabled={!draft || draft.loading || draft.binary}
          onClick={() => askAgent(composer, props.mount, props.path)}
        >
          Ask agent
        </Button>
        <Button
          size="xs"
          disabled={saving}
          onClick={() => {
            loadedFor.current = '';
            props.onDiscard();
            setReload((value) => value + 1);
          }}
        >
          Reload
        </Button>
      </div>

      {error ? (
        <div class="p-2">
          <InlineError>{error}</InlineError>
        </div>
      ) : null}
      {draft?.error ? (
        <div class="p-2">
          <InlineError>{draft.error}</InlineError>
        </div>
      ) : null}
      {draft?.binary ? (
        <div class="p-4 text-xs text-ink/60">
          This file is binary. Download it from the browser instead of editing it as text.
        </div>
      ) : draft?.loading || draft === undefined ? (
        <div class="p-4 text-xs text-ink/50">Loading {displayPath(props.path)}…</div>
      ) : null}

      <div
        ref={host}
        class="min-h-0 flex-1 overflow-hidden"
        hidden={Boolean(draft?.binary || draft?.loading || !draft || conflict)}
      />

      {conflict !== null ? (
        <Dialog
          title="Unsaved draft found"
        onClose={props.onCloseTab}
        footer={
          <>
            <Button onClick={props.onCloseTab}>Cancel</Button>
            <Button
              onClick={() => {
                if (!conflict) return;
                clearDraft(props.mount, props.path);
                props.onDraft({ content: conflict.server, saved: conflict.server });
                setConflict(null);
              }}
            >
              Discard draft
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                if (!conflict) return;
                props.onDraft({ content: conflict.stored, saved: conflict.server });
                setConflict(null);
              }}
            >
              Keep draft
            </Button>
          </>
        }
        maxWidthClass="max-w-sm"
      >
        <p class="p-4 text-xs text-ink/70">
          {displayPath(props.path)} has an unsaved draft from an earlier visit. Keep it, discard it and load the
          server's copy, or cancel and close this tab.
        </p>
        </Dialog>
      ) : null}
    </div>
  );
}
