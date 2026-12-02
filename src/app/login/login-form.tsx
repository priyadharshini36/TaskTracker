"use client";

import { useActionState } from "react";
import { loginAction } from "@/lib/auth-actions";
import { initialState } from "@/lib/action-state";
import { Button, Card } from "@/components/ui";
import { Field, Input } from "@/components/form";

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(loginAction, initialState);
  return (
    <Card className="p-6">
      <form action={action} className="space-y-4">
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <Field label="Email" htmlFor="email" error={state.fieldErrors?.email}>
          <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
        </Field>
        <Field label="Password" htmlFor="password" error={state.fieldErrors?.password}>
          <Input id="password" name="password" type="password" autoComplete="current-password" required />
        </Field>
        {state.message && !state.ok ? <p role="alert" className="text-sm text-danger">{state.message}</p> : null}
        <Button type="submit" loading={pending} className="w-full">Sign in</Button>
      </form>
    </Card>
  );
}
