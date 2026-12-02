/** Shared shape for server-action results consumed by forms and toasts. */
export interface ActionState {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
}

export const initialState: ActionState = { ok: false };

export function fail(message: string, fieldErrors?: Record<string, string>): ActionState {
  return { ok: false, message, fieldErrors };
}

export function succeed(message?: string): ActionState {
  return { ok: true, message };
}

/** Flattens a zod error into { field: firstMessage }. */
export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = String(i.path[0] ?? "form");
    if (!(key in out)) out[key] = i.message;
  }
  return out;
}

/** Turns anything thrown inside an action into a friendly ActionState. */
export function toFailure(err: unknown): ActionState {
  if (err instanceof Error && err.name === "ForbiddenError") return fail(err.message);
  console.error(err);
  return fail("Something went wrong. Please try again.");
}
