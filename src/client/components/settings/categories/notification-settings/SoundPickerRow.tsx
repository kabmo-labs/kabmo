/**
 * @license
 * SPDX-License-Identifier: MIT
 */

import { useRef } from 'preact/hooks';
import { Loader2, Upload, Volume2 } from 'lucide-preact';
import { SearchSelect, type SearchSelectOption } from '@/client/components/common/search-select';
import { NOTIFICATION_SOUND_ACCEPT } from '@/shared/lib/notifications/sound-catalog';

interface SoundPickerRowProps {
  /** Visible row heading, also the accessible prefix for its controls. */
  title: string;
  description: string;
  /** Accessible name of the picker, e.g. "Done sound". */
  pickerLabel: string;
  value: string;
  options: readonly SearchSelectOption[];
  onChange: (value: string) => void;
  onTest: () => void;
  testing: boolean;
  onUpload: (file: File) => void;
  uploading: boolean;
  uploadDisabled: boolean;
}

export function SoundPickerRow({
  title,
  description,
  pickerLabel,
  value,
  options,
  onChange,
  onTest,
  testing,
  onUpload,
  uploading,
  uploadDisabled,
}: SoundPickerRowProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="rounded-lg border border-ink/10 bg-canvas/40 p-3 space-y-2">
      <div>
        <div className="text-sm font-semibold text-ink">{title}</div>
        <p className="text-ink/65 text-[11px] leading-relaxed">{description}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <SearchSelect
            value={value}
            options={options}
            placeholder="Choose a sound"
            ariaLabel={pickerLabel}
            allowEmpty={false}
            heading={pickerLabel}
            onChange={onChange}
            searchPlaceholder={`Search ${pickerLabel.toLowerCase()}…`}
            panelClassName="w-72 max-w-[calc(100vw-2rem)]"
          />
        </div>
        <button
          type="button"
          onClick={onTest}
          aria-label={`Test ${pickerLabel}`}
          className={`px-3 py-1.5 rounded-md border border-ink/20 bg-paper hover:bg-ink/5 text-ink font-medium text-[11px] flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
            testing ? 'border-ink bg-ink/10' : ''
          }`}
        >
          <Volume2 size={13} className={testing ? 'text-ink' : 'text-ink/70'} />
          <span>{testing ? 'Playing…' : 'Test'}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept={NOTIFICATION_SOUND_ACCEPT}
          className="hidden"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) onUpload(file);
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadDisabled || uploading}
          aria-label={`Upload ${pickerLabel}`}
          className="px-3 py-1.5 rounded-md border border-ink/20 bg-paper hover:border-ink/40 text-ink font-medium text-[11px] flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 size={13} className="animate-spin text-ink/60" />
          ) : (
            <Upload size={13} className="text-ink/60" />
          )}
          <span>{uploading ? 'Uploading…' : 'Upload'}</span>
        </button>
      </div>
    </div>
  );
}
