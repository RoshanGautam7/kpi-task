import { Avatar as Primitive } from 'radix-ui';
import { cn } from '@/lib/cn';

export function initials(name = '') {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
  return picked.map((word) => [...word][0].toUpperCase()).join('');
}

export function Avatar({ name, src, className }) {
  return (
    <Primitive.Root
      role="img"
      aria-label={name}
      className={cn(
        'bg-accent-soft text-accent inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-semibold',
        className,
      )}
    >
      <Primitive.Image src={src} alt="" className="size-full object-cover" />
      <Primitive.Fallback aria-hidden="true">{initials(name)}</Primitive.Fallback>
    </Primitive.Root>
  );
}

export function AvatarGroup({ people, max = 4 }) {
  const hidden = people.length - max;
  return (
    <div className="flex -space-x-1">
      {people.slice(0, max).map((person) => (
        <Avatar key={person.id} {...person} className="ring-surface ring-2" />
      ))}
      {hidden > 0 && (
        <span className="bg-sunken text-muted ring-surface z-0 inline-flex size-8 items-center justify-center rounded-full text-xs font-semibold ring-2">
          +{hidden}
        </span>
      )}
    </div>
  );
}
