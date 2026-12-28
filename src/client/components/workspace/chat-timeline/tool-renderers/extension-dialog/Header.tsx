import type { ReactNode } from 'preact/compat';
import { Sparkles, X } from 'lucide-preact';
import {
  isApprovalGateFrame,
  isPlanApprovalFrame,
  isTextToolCallConsentFrame,
  parseApprovalPrompt,
} from '@/shared/lib/chat/omp/approval-gate';

interface ExtensionDialogHeaderProps {
  title?: string;
  /** The frame's choices — a gate's are "Approve" / "Deny". */
  options?: readonly string[];
  /** omp 19.5.1's own marker on a permission `select` (see `isApprovalGateFrame`). */
  approval?: boolean;
  /** omp 19.8.3's plan-approval discriminator; such a frame is not a tool gate. */
  planFilePath?: string;
  methodLabel: string;
  badge: string;
  icon: ReactNode;
  onCancel: () => void;
}

export function ExtensionDialogHeader({
  title,
  options,
  approval: approvalFlag,
  planFilePath,
  methodLabel,
  badge,
  icon,
  onCancel,
}: ExtensionDialogHeaderProps) {
  // An approval gate's title is omp's WHOLE prompt, newline-separated
  // ("Allow tool: read\nReason: …\nPath: …"). The header is one truncated
  // line, so the raw title showed only "Allow tool: read" and clipped the
  // rest away — and the body below then repeated it. The header names the
  // TOOL, and the body carries the reason and the details.
  //
  // The gate is decided by the frame's own `approval` marker when omp sends
  // one (19.5.1+), and otherwise by the title AND the choice labels (see
  // `isApprovalGateFrame`): a model-authored question can carry the same
  // title, and that one is still a question.
  const gate = isApprovalGateFrame({ title, options, approval: approvalFlag, planFilePath });
  const plan = isPlanApprovalFrame({ approval: approvalFlag, planFilePath });
  const consent = isTextToolCallConsentFrame({ title, options, approval: approvalFlag, planFilePath });
  const approval = gate ? parseApprovalPrompt(title) : null;
  const heading = consent
    ? 'Enable text tool calls?'
    : plan
      ? 'Plan approval'
      : approval
        ? `Allow ${approval.tool}`
        : title || methodLabel;
  const subtitle = consent
    ? 'The model tried to call a tool by writing it as plain text. Nothing ran.'
    : plan
      ? 'Review the plan before implementation starts.'
      : gate
        ? 'The agent wants to run this. Review it before you allow.'
        : 'Autonomous agent inquiry requiring user confirmation';

  return (
    <div className="flex items-center justify-between border-b border-ink/8 bg-canvas/40 px-5 py-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink/12 bg-paper text-ink shadow-xs">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[14px] font-semibold tracking-tight text-ink">
              {heading}
            </h3>
            <span className="flex items-center gap-1 rounded-full border border-ink/10 bg-paper px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-ink/60 uppercase">
              <Sparkles size={9} className="text-ink/40" />
              {badge}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-ink/50">
            {subtitle}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onCancel}
        aria-label="Close dialog (Esc)"
        title="Cancel (Esc)"
        className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-ink/10 text-ink/45 transition-colors hover:border-ink/25 hover:bg-ink/5 hover:text-ink"
      >
        <X size={14} />
      </button>
    </div>
  );
}
