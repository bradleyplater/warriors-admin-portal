"use client";

import { Button } from "@/app/_ui";
import { deleteHomeSlideAction } from "./actions";

// Asks first: deleting also removes the photo from S3, so there's nothing
// to recover afterwards.
export function DeleteSlideButton({
  slideKey,
  position,
}: {
  slideKey: string;
  position: number;
}) {
  return (
    <form
      action={deleteHomeSlideAction.bind(null, slideKey)}
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Delete slide ${position} and its photo? This can't be undone. To take it off the website but keep it, untick "Show on website" instead.`,
          )
        ) {
          event.preventDefault();
        }
      }}
    >
      <Button type="submit" variant="danger" size="sm">
        Delete<span className="sr-only"> slide {position}</span>
      </Button>
    </form>
  );
}
