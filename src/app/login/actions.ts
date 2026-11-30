"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ email: z.string().email(), password: z.string().min(1).max(200) });

export async function login(_: { error?: string } | undefined, form: FormData) {
  const parsed = schema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "Adj meg érvényes e-mail-címet és jelszót." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Hibás e-mail-cím vagy jelszó." }; // nem árulunk el részleteket
  const next = String(form.get("next") ?? "");
  redirect(/^\/(dashboard|exams|question-bank|imports|settings)(\/|$)/.test(next) ? next : "/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
