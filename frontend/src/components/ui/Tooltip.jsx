import { Tooltip as Primitive } from 'radix-ui';

export const TooltipProvider = Primitive.Provider;

/** Supplementary text only: touch users do not see tooltips. */
export function Tooltip({ content, children }) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          sideOffset={6}
          className="bg-ink text-canvas animate-fade-in z-50 rounded-md px-2.5 py-1.5 text-xs"
        >
          {content}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
