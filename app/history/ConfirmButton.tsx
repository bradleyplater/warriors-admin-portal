"use client";

import type { ReactNode } from "react";
import { Button } from "@/app/_ui";

// A one-button form that asks before running a delete.
export function ConfirmButton({
  action,
  question,
  children,
}: {
  action: () => Promise<void>;
  question: string;
  children: ReactNode;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(question)) event.preventDefault();
      }}
    >
      <Button type="submit" variant="danger" size="sm">
        {children}
      </Button>
    </form>
  );
}
