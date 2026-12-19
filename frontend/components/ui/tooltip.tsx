"use client";

import { Tooltip as Primitive } from "radix-ui";
import type { ReactElement, ReactNode } from "react";
import { usePortalContainer } from "./portal";

/**
 * A short label shown on hover and keyboard focus (Radix Tooltip). It supplements, never replaces, an accessible
 * name: the trigger must already be named (IconButton requires `label`). Touch screens do not show tooltips.
 */
export function Tooltip({ content, side = "bottom", children, delay = 300 }: {
  content: ReactNode; side?: "top" | "right" | "bottom" | "left"; children: ReactElement; delay?: number;
}) {
  const container = usePortalContainer();
  return <Primitive.Provider delayDuration={delay} skipDelayDuration={200}>
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      <Primitive.Portal container={container}>
        <Primitive.Content side={side} sideOffset={6} collisionPadding={8} className="ui-tooltip">
          {content}
          <Primitive.Arrow className="ui-tooltip-arrow" width={10} height={5} />
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  </Primitive.Provider>;
}
