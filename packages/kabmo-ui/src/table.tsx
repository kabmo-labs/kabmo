/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The table kit: one frame, one row state, and a declarative table for the
 * common columns-and-rows case.
 */

import type { ComponentChildren } from 'preact';
import { fromNestedControl, keyFromNestedControl } from './dom-guard';

export interface TableProps {
  ariaLabel: string;
  children: ComponentChildren;
}

/** A scrollable table frame. */
export function Table({ ariaLabel, children }: TableProps) {
  return (
    <div
      tabIndex={0}
      class="min-h-0 w-full overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/20"
    >
      <table aria-label={ariaLabel} class="w-full border-collapse text-left text-xs text-ink">
        {children}
      </table>
    </div>
  );
}

export interface TableRowProps {
  children: ComponentChildren;
  selected?: boolean;
  onClick?: () => void;
}

/** One row; a click makes the whole row a target. */
export function TableRow({ children, selected = false, onClick }: TableRowProps) {
  const frame = `border-b border-ink/5 transition-colors ${
    selected ? 'bg-ink/8' : onClick ? 'cursor-pointer hover:bg-ink/5' : ''
  }`;
  return (
    <tr
      class={frame}
      aria-selected={selected || undefined}
      onClick={
        onClick
          ? (event) => {
              // A control in a cell keeps its own click.
              if (fromNestedControl(event)) return;
              onClick();
            }
          : undefined
      }
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (keyFromNestedControl(event)) return;
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onClick();
            }
          : undefined
      }
    >
      {children}
    </tr>
  );
}

export interface TableCellProps {
  children: ComponentChildren;
  header?: boolean;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

/** A cell; `header` renders `th` with the micro-header treatment. */
export function TableCell({ children, header = false, align = 'left', width }: TableCellProps) {
  const className = `${header ? 'text-[10px] uppercase font-mono text-ink/40' : 'text-ink'} px-2 py-1.5 ${
    align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
  }`;
  if (header) {
    return (
      <th scope="col" class={className} style={width ? { width } : undefined}>
        {children}
      </th>
    );
  }
  return (
    <td class={className} style={width ? { width } : undefined}>
      {children}
    </td>
  );
}

export interface DataTableColumn {
  id: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

export interface DataTableProps {
  ariaLabel: string;
  columns: readonly DataTableColumn[];
  rows: ReadonlyArray<Record<string, ComponentChildren>>;
  rowKey: (row: Record<string, ComponentChildren>, index: number) => string;
  onRowClick?: (row: Record<string, ComponentChildren>) => void;
  selectedKey?: string | null;
  emptyText?: string;
}

/** The common case: columns plus rows, with a header and one empty state. */
export function DataTable({
  ariaLabel,
  columns,
  rows,
  rowKey,
  onRowClick,
  selectedKey = null,
  emptyText = 'Nothing to show.',
}: DataTableProps) {
  return (
    <Table ariaLabel={ariaLabel}>
      <thead>
        <tr>
          {columns.map((column) => (
            <TableCell key={column.id} header align={column.align} width={column.width}>
              {column.label}
            </TableCell>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length} class="px-2 py-3 text-center text-[11px] text-ink/45">
              {emptyText}
            </td>
          </tr>
        ) : (
          rows.map((row, index) => {
            const key = rowKey(row, index);
            return (
              <TableRow
                key={key}
                selected={selectedKey === key}
                {...(onRowClick ? { onClick: () => onRowClick(row) } : {})}
              >
                {columns.map((column) => (
                  <TableCell key={column.id} align={column.align}>
                    {row[column.id]}
                  </TableCell>
                ))}
              </TableRow>
            );
          })
        )}
      </tbody>
    </Table>
  );
}
