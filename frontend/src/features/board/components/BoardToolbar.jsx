import { EyeOff, ListFilter, Rows3, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  Dropdown,
  DropdownCheckboxItem,
  DropdownRadioGroup,
  DropdownRadioItem,
} from '@/components/ui/Dropdown';
import { CARD_FIELDS, GROUPINGS, PRIORITIES } from '../constants';

function toggled(set, value) {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

// Props and ref pass through, so the button can be a menu trigger.
function ToolButton({ icon: Icon, children, count, ...props }) {
  return (
    <Button variant="secondary" size="sm" {...props}>
      <Icon className="size-4" aria-hidden="true" />
      {children}
      {count > 0 && (
        <span className="bg-accent-soft text-accent rounded px-1.5 text-xs">{count}</span>
      )}
    </Button>
  );
}

function CheckMenu({ label, trigger, options, selected, onChange }) {
  return (
    <Dropdown align="start" label={label} trigger={trigger}>
      {options.map((option) => (
        <DropdownCheckboxItem
          key={option.value}
          checked={selected.has(option.value)}
          onCheckedChange={() => onChange(toggled(selected, option.value))}
        >
          {option.label}
        </DropdownCheckboxItem>
      ))}
    </Dropdown>
  );
}

/** Controlled: the parent owns the view settings. */
export function BoardToolbar({
  groupBy,
  onGroupByChange,
  hidden,
  onHiddenChange,
  priorities,
  onPrioritiesChange,
  onShare,
}) {
  const grouping = GROUPINGS.find((item) => item.value === groupBy);

  return (
    <div role="group" aria-label="Board options" className="flex flex-wrap items-center gap-2">
      <Dropdown
        align="start"
        label="Group by"
        trigger={<ToolButton icon={Rows3}>Group: {grouping.label}</ToolButton>}
      >
        <DropdownRadioGroup value={groupBy} onValueChange={onGroupByChange}>
          {GROUPINGS.map((item) => (
            <DropdownRadioItem key={item.value} value={item.value}>
              {item.label}
            </DropdownRadioItem>
          ))}
        </DropdownRadioGroup>
      </Dropdown>
      <CheckMenu
        label="Hide on cards"
        trigger={
          <ToolButton icon={EyeOff} count={hidden.size}>
            Hide
          </ToolButton>
        }
        options={CARD_FIELDS}
        selected={hidden}
        onChange={onHiddenChange}
      />
      <CheckMenu
        label="Show priorities"
        trigger={
          <ToolButton icon={ListFilter} count={priorities.size}>
            Filter
          </ToolButton>
        }
        options={PRIORITIES}
        selected={priorities}
        onChange={onPrioritiesChange}
      />
      <ToolButton icon={Share2} onClick={onShare} className="sm:ml-auto">
        Share
      </ToolButton>
    </div>
  );
}
