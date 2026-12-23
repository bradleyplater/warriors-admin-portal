import { NoSuchKey } from "@aws-sdk/client-s3";
import { listHomeSlides } from "@/lib/repositories";
import { HOME_SLIDE_KEY_PREFIX } from "@/lib/schemas";
import { readObject } from "@/lib/photos";

// Read-through for previews inside the portal, like the game photo route.
// Only keys on the current carousel are served, so the route can't be used
// to read arbitrary bucket objects.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const key = `${HOME_SLIDE_KEY_PREFIX}${name}`;
  const slides = await listHomeSlides();
  if (!slides.some((slide) => slide.key === key)) {
    return new Response("Not found", { status: 404 });
  }

  let body: Uint8Array;
  try {
    body = await readObject(key, "Home slide photo");
  } catch (error) {
    if (error instanceof NoSuchKey) {
      return new Response("Not found", { status: 404 });
    }
    throw error;
  }
  return new Response(Buffer.from(body), {
    headers: {
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      // Keys are never reused for different content.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
