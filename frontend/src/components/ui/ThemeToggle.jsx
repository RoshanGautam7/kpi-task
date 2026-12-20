import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/theme';
import { Button } from './Button';
import { Dropdown, DropdownRadioGroup, DropdownRadioItem } from './Dropdown';

const OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const current = OPTIONS.find((option) => option.value === theme);

  return (
    <Dropdown
      label="Theme"
      trigger={
        <Button variant="ghost" size="icon" aria-label={`Theme: ${current.label}`}>
          <current.icon className="size-4" aria-hidden="true" />
        </Button>
      }
    >
      <DropdownRadioGroup value={theme} onValueChange={setTheme}>
        {OPTIONS.map(({ value, label, icon: Icon }) => (
          <DropdownRadioItem key={value} value={value}>
            <Icon className="text-muted size-4" aria-hidden="true" />
            {label}
          </DropdownRadioItem>
        ))}
      </DropdownRadioGroup>
    </Dropdown>
  );
}
