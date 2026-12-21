import { Check } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

const ITEM =
  'flex h-10 cursor-pointer items-center gap-2 rounded-md px-2.5 outline-none select-none data-[highlighted]:bg-sunken sm:h-8';

export function Dropdown({ trigger, label, align = 'end', children }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          sideOffset={6}
          className="bg-raised border-line shadow-float data-[state=open]:animate-rise z-50 min-w-44 rounded-xl border p-1.5"
        >
          {label && (
            <DropdownMenu.Label className="text-muted px-2.5 py-1 text-xs">
              {label}
            </DropdownMenu.Label>
          )}
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function DropdownItem(props) {
  return <DropdownMenu.Item className={ITEM} {...props} />;
}

/** Stays open so several options can be toggled in one visit. */
export function DropdownCheckboxItem({ children, ...props }) {
  return (
    <DropdownMenu.CheckboxItem
      className={ITEM}
      onSelect={(event) => event.preventDefault()}
      {...props}
    >
      {children}
      <DropdownMenu.ItemIndicator className="ml-auto">
        <Check className="text-accent size-4" aria-hidden="true" />
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.CheckboxItem>
  );
}

export function DropdownRadioGroup(props) {
  return <DropdownMenu.RadioGroup {...props} />;
}

export function DropdownRadioItem({ children, ...props }) {
  return (
    <DropdownMenu.RadioItem className={ITEM} {...props}>
      {children}
      <DropdownMenu.ItemIndicator className="ml-auto">
        <Check className="text-accent size-4" aria-hidden="true" />
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.RadioItem>
  );
}
