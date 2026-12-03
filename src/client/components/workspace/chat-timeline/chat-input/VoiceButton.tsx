import { Loader2, Mic, MicOff } from 'lucide-preact';
import { ACTION_BASE } from '@/client/components/workspace/chat-timeline/chat-input/action-base';

export interface VoiceButtonProps {
  /** The browser can capture audio. False renders nothing. */
  supported?: boolean;
  listening?: boolean;
  /** True from release until the transcript lands; the button shows a spinner. */
  busy?: boolean;
  /** Engine + language the next utterance will use, for the tooltip. */
  hint?: string;
  onToggle?: () => void;
  /** 32px on a phone (the touch floor's real geometry), 28px on the desktop. */
  isMobile: boolean;
  className?: string;
}

/**
 * The dictation toggle: idle mic → pulsing red mic-off while recording →
 * spinner while transcribing. It lives beside the phone's textarea (right of
 * the draft, above Send) and in the desktop toolbar; both hosts share the one
 * `ACTION_BASE` geometry so the two copies cannot drift.
 */
export function VoiceButton({ supported, listening, busy, hint, onToggle, isMobile, className = '' }: VoiceButtonProps) {
  if (!supported) return null;
  const size = isMobile ? 'w-8 h-8' : 'w-7 h-7';
  const iconSize = isMobile ? 14 : 12;

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={busy}
      className={`${ACTION_BASE} ${size} ${className} ${
        busy
          ? 'text-ink/40 cursor-wait'
          : listening
            ? 'bg-error-text text-canvas animate-pulse shadow-xs'
            : 'text-ink/50 hover:text-ink hover:bg-ink/10'
      }`}
      title={
        busy
          ? 'Transcribing…'
          : listening
            ? 'Stop recording'
            : `Voice input — ${hint ?? 'speech-to-text'}`
      }
    >
      {busy ? (
        <Loader2 size={iconSize} className="animate-spin" />
      ) : listening ? (
        <MicOff size={iconSize} />
      ) : (
        <Mic size={iconSize} />
      )}
    </button>
  );
}
