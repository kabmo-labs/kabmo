/**
 * @license
 * SPDX-License-Identifier: MIT
 */

/**
 * The section list — the panel's sidebar, drawn the way the wiki panel draws its
 * nav, with one difference forced by the subject: at a narrow container the
 * sections become a horizontal strip above the content instead of a column
 * beside it.
 *
 * The wiki can hide its nav behind a drill because a reader there goes nav →
 * page; a forge reader moves between sections constantly (a PR that closes an
 * issue is two sections apart), so the switch has to stay on screen at every
 * width. A strip costs one line and keeps the counts visible, where a drill
 * would bury the panel's primary axis one click deep.
 *
 * A count of zero is shown rather than hidden — "0 releases" is information, and
 * a missing row would make the reader wonder whether the section exists at all.
 * A `+` says the host returned a full page, and a `!` says the section could not
 * be read at all (a 403 is not an empty project). Both carry a tooltip, because
 * a one-character answer is only useful when it can be explained.
 *
 * There is no provider header here: the header's own chip already names the
 * host, and a second `GITHUB` label six lines below it was the panel saying the
 * same thing twice in a 40px column.
 *
 * The state filter (open / closed / all) is deliberately NOT here. It belongs to
 * the list it filters, so it sits in the header beside the search — a control
 * that changes the list must not look like a fourth section.
 */

import { NavList } from '@kabmo-labs/kabmo-ui/components';
import type { ForgeList, ForgeProvider, ForgeSection } from '../protocol';
import { Glyph, ICON } from './Glyph';
import { countLabel, countTitle, sectionLabel, sectionShort } from './format';

interface SidebarProps {
  sections: readonly ForgeSection[];
  active: ForgeSection;
  list: ForgeList | null;
  provider: ForgeProvider;
  onSelect: (section: ForgeSection) => void;
}

/** The mark a section's row carries, so the three are distinguishable at a glance. */
const SECTION_ICON: Record<ForgeSection, string> = {
  issues: ICON.issueOpen,
  pulls: ICON.pull,
  releases: ICON.release,
};

export function Sidebar({ sections, active, list, provider, onSelect }: SidebarProps) {
  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-canvas/40">
      <NavList
        ariaLabel="Sections"
        orientation="responsive"
        className="min-h-0 flex-1"
        value={active}
        onChange={(next) => onSelect(next as ForgeSection)}
        items={sections.map((section) => {
          const data = list?.sections[section];
          const count = countLabel(data);
          const name = sectionLabel(section, provider);
          // The name is stated ONCE, explicitly. Both the long and the short
          // label are in the DOM (the breakpoint decides which is drawn), so
          // without this the accessible name concatenates them — measured as
          // `IssuesIssues2+`, which a screen reader reads as two words and a
          // count with no separation.
          const accessibleName = count ? `${name}, ${count} items` : name;
          return {
            value: section,
            label: name,
            shortLabel: sectionShort(section, provider),
            ariaLabel: accessibleName,
            title: name,
            icon: <Glyph path={SECTION_ICON[section]} size={11} />,
            hint: (
              <span
                title={countTitle(data)}
                className={`pl-1 tabular-nums ${data?.failed ? 'text-error-text' : 'text-ink/60'}`}
              >
                {count}
              </span>
            ),
          };
        })}
      />
    </div>
  );
}
