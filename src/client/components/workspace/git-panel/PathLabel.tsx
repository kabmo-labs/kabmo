import { useRef } from 'preact/hooks';
import { useMiddleEllipsis } from '@/client/hooks/ui/middle-ellipsis';

interface PathLabelProps {
  file: string;
  fileNameClassName?: string;
}

/**
 * One flattened change row's filename and directory.
 *
 * The filename keeps its natural width while the path is `flex-1 basis-0`, so
 * the path yields first; a shrinking path is cut in the middle to keep both its
 * root and its nearest parent readable.
 */
export function PathLabel({ file, fileNameClassName = '' }: PathLabelProps) {
  const cut = file.lastIndexOf('/');
  const fileName = cut === -1 ? file : file.slice(cut + 1);
  const dirPath = cut === -1 ? '' : file.slice(0, cut);
  return (
    <span className="flex min-w-0 flex-1 items-center">
      <span className={`min-w-0 shrink truncate ${fileNameClassName}`} title={file}>
        {fileName}
      </span>
      {dirPath && <MiddleEllipsisPath text={dirPath} />}
    </span>
  );
}

function MiddleEllipsisPath({ text }: { text: string }) {
  const pathRef = useRef<HTMLSpanElement>(null);
  const fitted = useMiddleEllipsis(pathRef, text);
  return (
    <span
      ref={pathRef}
      data-path-ellipsis
      className="relative ml-1 block min-w-0 flex-1 overflow-hidden whitespace-nowrap text-[10px] text-ink/40"
      title={fitted.truncated ? text : undefined}
    >
      {fitted.text}
    </span>
  );
}
