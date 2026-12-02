"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { authenticate, createSession, destroySession } from "./auth";
import { fail, toFailure, zodFieldErrors, type ActionState } from "./action-state";

const loginSchema = z.object({
  email: z.string().trim().min(1, "Enter your email").email("Enter a valid email"),
  password: z.string().min(1, "Enter your password"),
  next: z.string().optional(),
});

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fail("Please fix the highlighted fields.", zodFieldErrors(parsed.error.issues));
  try {
    const user = await authenticate(parsed.data.email, parsed.data.password);
    if (!user) return fail("Incorrect email or password.");
    await createSession(user);
  } catch (err) {
    return toFailure(err);
  }
  const next = parsed.data.next;
  // Only allow same-site relative redirects.
  redirect(next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/");
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
