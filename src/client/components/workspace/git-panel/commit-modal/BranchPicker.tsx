import { useMemo } from 'preact/hooks';
import { SearchSelect, type SearchSelectOption } from '@/client/components/common/search-select';
import { HEAD_REF, localBranchRef, remoteBranchRef } from '@/shared/lib/fs/commit-ref';

interface BranchPickerProps {
  isGraphMode: boolean;
  value: string;
  branches?: string[];
  remoteBranches?: string[];
  workspaceBranch?: string;
  detached?: boolean;
  onChange: (ref: string) => void;
}

export function BranchPicker({
  isGraphMode,
  value,
  branches = [],
  remoteBranches = [],
  workspaceBranch,
  detached,
  onChange,
}: BranchPickerProps) {
  const options = useMemo(() => {
    const rows: SearchSelectOption[] = [];
    const local = [...branches];
    if (
      !isGraphMode &&
      workspaceBranch &&
      workspaceBranch !== 'HEAD' &&
      !detached &&
      !local.includes(workspaceBranch)
    ) {
      local.unshift(workspaceBranch);
    }
    if (!isGraphMode && (detached || workspaceBranch === 'HEAD')) {
      rows.push({ value: HEAD_REF, label: 'HEAD (detached)', group: 'Local' });
    }
    for (const name of local) {
      rows.push({ value: localBranchRef(name), label: name, group: 'Local' });
    }
    for (const name of remoteBranches) {
      rows.push({ value: remoteBranchRef(name), label: name, group: 'Remote' });
    }
    return rows;
  }, [branches, remoteBranches, workspaceBranch, detached, isGraphMode]);

  return (
    <div className="min-w-0 lg:w-64">
      <SearchSelect
        value={value}
        options={options}
        placeholder={isGraphMode ? 'All branches & tags' : 'Select branch'}
        ariaLabel={isGraphMode ? 'Graph branch' : 'History branch'}
        onChange={onChange}
        allowEmpty={isGraphMode}
        searchable
        heading="Branches"
        searchPlaceholder="Search branches…"
      />
    </div>
  );
}
