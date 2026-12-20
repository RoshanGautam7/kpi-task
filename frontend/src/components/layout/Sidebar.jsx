import { NavLink } from 'react-router';
import { cn } from '@/lib/cn';

const ITEM =
  'flex h-11 w-full items-center gap-2.5 rounded-lg px-3 font-medium transition-colors sm:h-9';
const tone = (active) =>
  active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-sunken hover:text-ink';

const EXPANDED = { item: '', label: '', heading: '' };
// Tablets always show the rail; large screens show it only when collapsed.
const RAIL = {
  auto: {
    item: 'md:justify-center md:px-0 lg:justify-start lg:px-3',
    label: 'md:sr-only lg:not-sr-only',
    heading: 'md:sr-only lg:not-sr-only',
  },
  always: { item: 'justify-center px-0', label: 'sr-only', heading: 'sr-only' },
};

/** An item is a route (`to`) or an action (`onSelect` with `active`). */
function Item({ item, classes, onNavigate }) {
  const { to, label, icon: Icon, active, onSelect } = item;
  const content = (
    <>
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span className={cn('truncate', classes.label)}>{label}</span>
    </>
  );

  if (to) {
    return (
      <NavLink
        to={to}
        end
        title={label}
        onClick={onNavigate}
        className={({ isActive }) => cn(ITEM, classes.item, tone(isActive))}
      >
        {content}
      </NavLink>
    );
  }
  return (
    <button
      type="button"
      title={label}
      aria-current={active ? 'page' : undefined}
      onClick={() => {
        onSelect();
        onNavigate?.();
      }}
      className={cn(ITEM, classes.item, tone(active))}
    >
      {content}
    </button>
  );
}

/** `sections`: [{ title?, items }]. `rail`: undefined, 'auto' or 'always'. */
export function Sidebar({ sections, rail, onNavigate }) {
  const classes = RAIL[rail] ?? EXPANDED;
  return (
    <nav aria-label="Main" className="grid gap-4">
      {sections.map((section, index) => (
        <div key={section.title ?? index} className="grid gap-0.5">
          {section.title && (
            <h2
              className={cn(
                'text-muted px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase',
                classes.heading,
              )}
            >
              {section.title}
            </h2>
          )}
          {section.items.map((item) => (
            <Item key={item.label} item={item} classes={classes} onNavigate={onNavigate} />
          ))}
        </div>
      ))}
    </nav>
  );
}
