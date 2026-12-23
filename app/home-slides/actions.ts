"use server";

import { revalidatePath } from "next/cache";
import { moveHomeSlide, updateHomeSlide } from "@/lib/repositories";
import { HomeSlideCaptionSchema } from "@/lib/schemas";
import {
  addHomeSlideWithPhoto,
  deleteHomeSlideWithPhoto,
} from "@/lib/home-slides/service";
import type { HomeSlideFormState } from "./form-state";

const PATH = "/home-slides";

export async function addHomeSlideAction(
  _prevState: HomeSlideFormState,
  formData: FormData,
): Promise<HomeSlideFormState> {
  const caption = String(formData.get("caption") ?? "");
  const visible = formData.get("visible") === "on";
  const photo = formData.get("photo");

  const result = await addHomeSlideWithPhoto({
    caption,
    visible,
    // An empty file input submits a zero-byte file.
    photo: photo instanceof Blob && photo.size > 0 ? photo : undefined,
  });
  if (!result.ok) {
    return { errors: result.errors, saved: false, caption, visible };
  }
  revalidatePath(PATH);
  return { errors: {}, saved: true };
}

export async function updateHomeSlideAction(
  key: string,
  _prevState: HomeSlideFormState,
  formData: FormData,
): Promise<HomeSlideFormState> {
  const submitted = String(formData.get("caption") ?? "");
  const visible = formData.get("visible") === "on";
  const caption = HomeSlideCaptionSchema.safeParse(submitted);
  if (!caption.success) {
    return {
      errors: { caption: caption.error.issues.map((issue) => issue.message) },
      saved: false,
      caption: submitted,
      visible,
    };
  }

  await updateHomeSlide(key, { caption: caption.data, visible });
  revalidatePath(PATH);
  return { errors: {}, saved: true };
}

export async function moveHomeSlideAction(
  key: string,
  direction: "earlier" | "later",
): Promise<void> {
  await moveHomeSlide(key, direction);
  revalidatePath(PATH);
}

export async function deleteHomeSlideAction(key: string): Promise<void> {
  await deleteHomeSlideWithPhoto(key);
  revalidatePath(PATH);
}
