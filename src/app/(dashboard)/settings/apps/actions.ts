"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** Disconnect Claude/ChatGPT: Supabase revokes the consent, its sessions and refresh tokens. */
export async function disconnectApp(formData: FormData) {
  const clientId = String(formData.get("client_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(clientId)) return;
  const supabase = await createClient();
  const { error } = await supabase.auth.oauth.revokeGrant({ clientId });
  if (error) console.warn("Disconnecting an app failed:", error.message);
  revalidatePath("/settings/apps");
}
