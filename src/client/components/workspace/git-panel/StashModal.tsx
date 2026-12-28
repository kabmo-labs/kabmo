import { Archive } from 'lucide-preact';
import type { FormEvent } from 'preact/compat';
import { useState } from 'preact/hooks';
import { Modal } from '@/client/components/common/Modal';
import { SearchSelect, type SearchSelectOption } from '@/client/components/common/search-select';

type StashScope = 'tracked' | 'staged' | 'untracked';

const SCOPE_OPTIONS: readonly SearchSelectOption[] = [
  { value: 'tracked', label: 'All changes', hint: 'Staged and unstaged tracked changes' },
  { value: 'staged', label: 'Staged only', hint: 'Unstaged changes stay in the working tree' },
  { value: 'untracked', label: 'All + untracked', hint: 'Also stash new files (-u)' },
];

const SCOPE_HINTS: Record<StashScope, string> = {
  tracked: 'Stashes staged and unstaged tracked changes. Untracked files stay.',
  staged: 'Stashes only staged changes. Unstaged changes stay in the working tree.',
  untracked: 'Stashes staged, unstaged and untracked files.',
};

interface GitStashModalProps {
  isBusy: boolean;
  onClose: () => void;
  onStash: (extra: Record<string, string>) => void;
}

/**
 * Stash creation as a dialog, so the scope and message are visible before the
 * action runs. The old controls lived in the collapsed section body while
 * `Save` sat in the header, which let a user stash everything expecting
 * staged-only. The three scopes mirror git's own verbs: tracked (default),
 * `--staged`, and `-u`.
 */
export function GitStashModal({ isBusy, onClose, onStash }: GitStashModalProps) {
  const [scope, setScope] = useState<StashScope>('tracked');
  const [message, setMessage] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    const extra: Record<string, string> = {};
    if (message.trim()) extra.message = message.trim();
    if (scope === 'staged') extra.staged = '1';
    else if (scope === 'untracked') extra.untracked = '1';
    onStash(extra);
  };

  return (
    <Modal
      onClose={onClose}
      maxWidthClass="max-w-sm"
      header={
        <div className="flex items-center gap-2">
          <Archive size={16} className="text-ink/60 flex-shrink-0" />
          <h3 className="text-sm font-semibold text-ink">Stash Changes</h3>
        </div>
      }
      form={{ onSubmit: submit, className: 'flex flex-col' }}
      footer={
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-ink/10">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded border border-ink/20 text-ink/70 hover:bg-ink/5 hover:text-ink transition-colors cursor-pointer text-xs"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isBusy}
            className="px-3 py-1.5 rounded bg-ink text-canvas hover:bg-ink/90 transition-colors cursor-pointer text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Stash
          </button>
        </div>
      }
    >
      <div className="px-4 py-4 flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-[10px] font-mono text-ink/60">Changes to stash</span>
          <SearchSelect
            value={scope}
            options={SCOPE_OPTIONS}
            placeholder="Choose what to stash"
            ariaLabel="Changes to stash"
            onChange={(value) => setScope(value as StashScope)}
            searchable={false}
            allowEmpty={false}
          />
          <p className="text-[10px] text-ink/50 leading-relaxed">{SCOPE_HINTS[scope]}</p>
        </div>
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.currentTarget.value)}
          placeholder="Stash message (optional)"
          aria-label="Stash message"
          className="w-full bg-paper border border-ink/20 rounded px-2 py-1.5 text-[11px] text-ink placeholder-ink/40 focus:outline-none focus:border-ink/40 transition-colors font-mono"
        />
      </div>
    </Modal>
  );
}
