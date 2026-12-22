"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTheTeam } from "@/lib/repositories";
import {
  createPlayerWithPhoto,
  photoFromFormData,
  updatePlayerWithPhoto,
} from "@/lib/players/service";
import type { PlayerFormState } from "./form-state";
import { parsePlayerFormData } from "./form-parsing";

export async function createPlayerAction(
  _prevState: PlayerFormState,
  formData: FormData,
): Promise<PlayerFormState> {
  const team = await getTheTeam();
  if (!team) {
    return {
      errors: { form: ["No team is configured — cannot create a player."] },
    };
  }

  const result = await createPlayerWithPhoto(
    parsePlayerFormData(formData, team._id),
    photoFromFormData(formData.get("photo")),
  );
  if (!result.ok) {
    return { errors: result.errors };
  }

  revalidatePath("/players");
  redirect("/players");
}

export async function updatePlayerAction(
  id: string,
  _prevState: PlayerFormState,
  formData: FormData,
): Promise<PlayerFormState> {
  const team = await getTheTeam();
  if (!team) {
    return {
      errors: { form: ["No team is configured — cannot update a player."] },
    };
  }

  const result = await updatePlayerWithPhoto(
    id,
    parsePlayerFormData(formData, team._id),
    photoFromFormData(formData.get("photo")),
    formData.get("removePhoto") !== null,
  );
  if (!result.ok) {
    return { errors: result.errors };
  }

  revalidatePath("/players");
  redirect("/players");
}
