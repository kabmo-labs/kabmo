import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ClipboardEvent, KeyboardEvent, ReactElement, RefObject } from 'preact/compat';
import { useComposerTrigger } from '@/client/hooks/chat/composer';
import { useComposerHistory } from '@/client/hooks/chat/composer/history';
import { useWordPrediction } from '@/client/hooks/chat/composer/use-word-prediction';
import { useOnClickOutside } from '@/client/hooks/ui/on-click-outside';
import { ComposerPicker, type ComposerPickerPlacement } from '@/client/components/common/ComposerPicker';
import { ComposerGhost } from '@/client/components/common/ComposerGhost';
import { resolveComposerKeybindings, type ComposerKeybinding } from '@/shared/lib/chat/composer/keybindings';
import { publishClientSignal } from '@/client/lib/signals';
import { absorbProvisionalSpace, insertWordSuffix } from '@/shared/lib/chat/composer/word-prediction';

export interface ComposerTextareaProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (options?: { steering?: boolean }) => void;
  disabled?: boolean;
  /** The server-injected settings map. The bindings are read out of it through
   *  `resolveComposerKeybindings`, which knows they live in the
   *  `kabmo_settings` blob rather than at the top level. */
  appSettings?: Record<string, any>;
  placeholder?: string;
  className?: string;
  onPaste?: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
  rootPath?: string | null;
  /** The open chat: `/` asks its own agent for the command list. */
  sessionId?: string | null;
  /**
   * The harness behind the open chat. A non-omp ACP agent has no omp
   * subagents, so the `@` pool drops those rows there; files stay.
   */
  harness?: string | null;
  /**
   * Whether the `@` / `/` / `!` / `#` autocomplete runs. Off for a composer with
   * nothing to complete against — the side-question form has no file tree, no
   * commands and no skills, and an `@` mention left in its text would reach the
   * model as a literal no prompt builder translates.
   */
  enablePicker?: boolean;
  /**
   * Where the popup opens (see `ComposerPickerProps.placement`). The docked
   * composer opens upward; a composer filling the viewport opens over the top
   * of its own textarea.
   */
  placement?: ComposerPickerPlacement;
  /**
   * Classes for the textarea's wrapper — the popup's positioning context. A
   * stretched composer makes it the flex member that owns the leftover height,
   * which is what lets the textarea be `h-full` inside it.
   */
  wrapperClassName?: string;
  /**
   * `mobile` makes a bare Enter insert a newline instead of sending: phone
   * keyboards have no Shift key, so the configured Enter-to-send binding would
   * leave no way to write a multi-line prompt. Modifier bindings
   * (Ctrl/Cmd + Enter) still work with a hardware keyboard; the send button is
   * the primary affordance on touch.
   */
  variant?: 'desktop' | 'mobile';
  /**
   * Externally owned textarea ref. The composer keeps its own for the picker,
   * so this is an ADDITIONAL handle — a modal uses it to size the box to its
   * content (`useAutoGrow`).
   */
  textareaRef?: RefObject<HTMLTextAreaElement | null>;
  /**
   * The composer's own element, for a caller that must WRITE into the draft
   * (a plugin's `useComposer().insert`, which places at the caret).
   *
   * Separate from `textareaRef` because that one is owned by a caller that
   * measures the box: two writers of one ref is how a plugin's caret position
   * and a grow hook's measurement end up fighting over the same node.
   */
  onReady?: (element: HTMLTextAreaElement | null) => void;
}

export function ComposerTextarea({
  value,
  onChange,
  onSend,
  disabled = false,
  appSettings,
  placeholder,
  className,
  onPaste,
  rootPath,
  sessionId,
  harness,
  enablePicker = true,
  placement = 'up',
  wrapperClassName = '',
  variant = 'desktop',
  textareaRef: externalRef,
  onReady,
}: ComposerTextareaProps): ReactElement {
  const isMobile = variant === 'mobile';
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  // The hint belongs to the resting box. A native placeholder survives focus
  // and then sits under the caret, reading as draft text; it is dropped the
  // moment the box is focused and comes back on blur while the draft is empty.
  const [focused, setFocused] = useState(false);
  // The caret drives both the prediction anchor and where a ghost suffix is
  // painted. `hasSelection` suppresses a ghost over selected text: omp would
  // answer for the selection's end, but accepting it would replace prose the
  // operator highlighted.
  const [caret, setCaret] = useState(value.length);
  const [hasSelection, setHasSelection] = useState(false);
  const [composing, setComposing] = useState(false);
  // Set when accepting a suffix moves the caret; the next render places it.
  const pendingCaret = useRef<number | null>(null);
  // Caret just after the space a Tab acceptance added, so the next typed
  // character can take its place instead of leaving `word .` or a double space.
  const provisionalSpace = useRef<number | null>(null);
  // Two owners, one node: the picker needs the element to place the caret after
  // a completion, and a caller may need it to measure the box.
  const setTextareaRef = (node: HTMLTextAreaElement | null) => {
    textareaRef.current = node;
    if (externalRef) externalRef.current = node;
    onReady?.(node);
  };
  const composer = useComposerTrigger({ value, setValue: onChange, textareaRef, disabled, rootPath, sessionId, harness, enabled: enablePicker });
  const history = useComposerHistory({ value, onChange, sessionId: sessionId ?? null, textareaRef });
  const prediction = useWordPrediction({
    value,
    cursor: caret,
    hasSelection,
    sessionId,
    // Only the focused box ghosts; a picker's own Tab/arrow handling must win,
    // and a disabled or composing box has no caret to complete.
    enabled: focused && !disabled && !composing && !composer.isOpen,
  });

  const syncSelection = (element: HTMLTextAreaElement) => {
    const start = element.selectionStart ?? element.value.length;
    const end = element.selectionEnd ?? start;
    setCaret(end);
    setHasSelection(start !== end);
  };

  useEffect(() => {
    const element = textareaRef.current;
    if (element) syncSelection(element);
  }, []);

  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    const caretAfterInsert = pendingCaret.current;
    if (caretAfterInsert !== null) {
      pendingCaret.current = null;
      element.focus();
      element.setSelectionRange(caretAfterInsert, caretAfterInsert);
      syncSelection(element);
      return;
    }
    // A programmatic draft change (history recall, picker insert) leaves the
    // browser's caret somewhere; read it instead of keeping the old offset.
    if (element.ownerDocument.activeElement === element) syncSelection(element);
  }, [value]);

  const acceptWord = (addSpace: boolean) => {
    const suffix = prediction.suffix;
    if (!suffix) return;
    const next = insertWordSuffix(value, caret, addSpace ? `${suffix} ` : suffix);
    prediction.accept();
    pendingCaret.current = next.caret;
    provisionalSpace.current = addSpace ? next.caret : null;
    onChange(next.value);
  };

  useOnClickOutside(wrapperRef, composer.close);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // The autocomplete owns Arrow/Enter/Tab/Escape while it is open.
    if (composer.handleKeyDown(e)) return;
    // Ctrl+R opens the searchable prompt history. Cmd+R stays the browser's
    // reload: on macOS it is the platform chord and intercepting it would
    // take away a gesture the composer has no business owning.
    if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'r' && sessionId) {
      e.preventDefault();
      publishClientSignal('prompt-history-open', { sessionId });
      return;
    }
    // Alt+/ finds text in the transcript; it is omp's chord and does not
    // collide with the browser's own find on any platform.
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === '/' || e.code === 'Slash') && sessionId) {
      e.preventDefault();
      publishClientSignal('transcript-find-open', { sessionId });
      return;
    }
    // Tab (or Right at the end of a line) takes the ghost suffix instead of
    // moving focus or the caret. This runs before history so a suggestion on a
    // one-line draft cannot be swallowed by the recall hook.
    const acceptKey = e.key === 'Tab'
      || (e.key === 'ArrowRight' && (caret === value.length || value[caret] === '\n'));
    if (
      prediction.suffix
      && !hasSelection
      && !composing
      && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey
      && acceptKey
    ) {
      e.preventDefault();
      acceptWord(e.key === 'Tab');
      return;
    }
    // ArrowUp / ArrowDown recall a previous prompt when the caret is at the
    // list's edge of the draft (see the hook). Checked before Enter so a
    // recalled prompt can be sent with the composer's normal binding.
    if (history.handleKey(e)) return;
    if (e.key !== 'Enter') return;

    const { send: sendBinding, newLine: newLineBinding, steering: steeringBinding } =
      resolveComposerKeybindings(appSettings);

    const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
    const isCtrlOrCmd = isMac ? e.metaKey : e.ctrlKey;
    const isShift = e.shiftKey;

    const checkBinding = (binding: ComposerKeybinding) => {
      if (binding === 'Enter' && !isShift && !isCtrlOrCmd && !e.altKey) return true;
      if (binding === 'Shift + Enter' && isShift && !isCtrlOrCmd && !e.altKey) return true;
      if (binding === 'Ctrl / Cmd + Enter' && !isShift && isCtrlOrCmd && !e.altKey) return true;
      return false;
    };

    // A bare Enter on touch inserts a newline (see `variant`); every modified
    // combination keeps its configured meaning.
    const bareEnter = !isShift && !isCtrlOrCmd && !e.altKey;
    if (isMobile && bareEnter) return;

    if (checkBinding(steeringBinding)) {
      e.preventDefault();
      if (!disabled) {
        onSend({ steering: true });
      }
    } else if (checkBinding(sendBinding)) {
      e.preventDefault();
      if (!disabled) onSend();
    } else if (checkBinding(newLineBinding)) {
      // Allow default behavior (new line)
    } else {
      // Prevent default for other Enter combinations to avoid unwanted new lines
      e.preventDefault();
    }
  };

  return (
    <div className={`relative ${wrapperClassName}`} ref={wrapperRef}>
      <textarea
        ref={setTextareaRef}
        data-testid="composer-input"
        value={value}
        onChange={(event) => {
          const adjusted = absorbProvisionalSpace(value, event.currentTarget.value, provisionalSpace.current);
          provisionalSpace.current = null;
          if (adjusted) {
            pendingCaret.current = adjusted.caret;
            const element = event.currentTarget;
            if (adjusted.value === value) {
              // The user's keystroke only added the provisional space back;
              // the prop does not change, so Preact will not rewrite the DOM.
              element.value = adjusted.value;
              element.setSelectionRange(adjusted.caret, adjusted.caret);
              syncSelection(element);
            } else {
              onChange(adjusted.value);
            }
            return;
          }
          composer.handleChange(event);
          syncSelection(event.currentTarget);
        }}
        onSelect={(event) => syncSelection(event.currentTarget)}
        onClick={(event) => syncSelection(event.currentTarget)}
        onCompositionStart={() => {
          setComposing(true);
          composer.handleCompositionStart();
        }}
        onCompositionEnd={(event) => {
          setComposing(false);
          composer.handleCompositionEnd();
          syncSelection(event.currentTarget);
        }}
        onKeyDown={handleKeyDown}
        onPaste={onPaste}
        onFocus={(event) => {
          setFocused(true);
          syncSelection(event.currentTarget);
        }}
        onBlur={() => setFocused(false)}
        disabled={disabled}
        placeholder={focused ? '' : placeholder}
        enterkeyhint={isMobile ? 'enter' : undefined}
        className={className}
        aria-autocomplete="list"
        aria-expanded={composer.isOpen}
        aria-controls={composer.listboxId}
        aria-haspopup="listbox"
        aria-activedescendant={
          composer.isOpen && composer.matches.length > 0
            ? composer.optionId(composer.activeIndex)
            : undefined
        }
      />

      {prediction.suffix && !hasSelection ? (
        <ComposerGhost
          textareaRef={textareaRef}
          value={value}
          cursor={caret}
          suffix={prediction.suffix}
          onAccept={() => acceptWord(true)}
        />
      ) : null}

      <ComposerPicker
        open={composer.isOpen}
        kind={composer.trigger?.kind ?? 'mention'}
        placement={placement}
        phase={composer.trigger?.phase ?? 'name'}
        items={composer.matches}
        activeIndex={composer.activeIndex}
        loading={composer.loading}
        error={composer.error}
        emptyText={composer.emptyText}
        listboxId={composer.listboxId}
        optionId={composer.optionId}
        onSelect={composer.selectItem}
        onHover={composer.setActiveIndex}
      />
    </div>
  );
}
