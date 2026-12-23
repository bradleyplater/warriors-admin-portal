import { Button } from "@/app/_ui";

// The submit for a form that stays on its page, with the outcome beside it.
export function SaveRow({
  label,
  pending,
  saved,
}: {
  label: string;
  pending: boolean;
  saved: boolean;
}) {
  return (
    <div className="flex items-center gap-3">
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : label}
      </Button>
      {saved && !pending && (
        <span role="status" className="t-label text-fg-secondary">
          Saved
        </span>
      )}
    </div>
  );
}
