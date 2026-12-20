import { Tabs as Primitive } from 'radix-ui';

export function Tabs({ label, items, defaultValue = items[0]?.value }) {
  return (
    <Primitive.Root defaultValue={defaultValue}>
      <Primitive.List
        aria-label={label}
        className="border-line flex gap-1 overflow-x-auto overflow-y-hidden border-b"
      >
        {items.map((item) => (
          <Primitive.Trigger
            key={item.value}
            value={item.value}
            className="text-muted hover:text-ink data-[state=active]:border-accent data-[state=active]:text-accent flex h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 font-medium whitespace-nowrap transition-colors focus-visible:-outline-offset-2 sm:h-10"
          >
            {item.icon && <item.icon className="size-4" aria-hidden="true" />}
            {item.label}
          </Primitive.Trigger>
        ))}
      </Primitive.List>
      {items.map((item) => (
        <Primitive.Content
          key={item.value}
          value={item.value}
          className="data-[state=active]:animate-fade-in pt-4"
        >
          {item.content}
        </Primitive.Content>
      ))}
    </Primitive.Root>
  );
}
