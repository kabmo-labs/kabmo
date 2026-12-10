/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The label editor for one tree entry. Split from the tree panel because the
 * panel is already a layout, a filter bar, a row list and a footer, and the
 * label form shares none of that chrome.
 */

import { Modal } from '@/client/components/common/Modal';

interface LabelEditorProps {
  title: string;
  value: string;
  saving: boolean;
  onInput: (value: string) => void;
  onCancel: () => void;
  onSave: () => void;
}

export function LabelEditor({ title, value, saving, onInput, onCancel, onSave }: LabelEditorProps) {
  return (
    <Modal
      onClose={onCancel}
      header={<span className="text-[13px] font-semibold text-ink">Label entry</span>}
      ariaLabel="Label session tree entry"
    >
      <p className="mb-2 text-[11.5px] leading-relaxed text-ink/60">{title}</p>
      <input
        value={value}
        autoFocus
        onInput={(event) => onInput(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          onSave();
        }}
        placeholder="milestone, decision, …"
        aria-label="Label"
        className="w-full rounded border border-ink/20 bg-canvas px-2 py-1.5 text-[12px] text-ink outline-none focus:border-ink/40"
      />
      <p className="mt-1.5 text-[10.5px] text-ink/45">An empty label clears it.</p>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-ink/20 px-3 py-1.5 text-[11.5px] text-ink/70 hover:bg-ink/5"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={onSave}
          className="rounded border border-ink/25 bg-ink/10 px-3 py-1.5 text-[11.5px] text-ink hover:bg-ink/15 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save label'}
        </button>
      </div>
    </Modal>
  );
}