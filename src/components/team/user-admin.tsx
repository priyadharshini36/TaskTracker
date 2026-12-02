"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { KeyRound, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Modal } from "../modal";
import { Field, Input, Select } from "../form";
import { Avatar, Badge, Button, Card } from "../ui";
import { useToast } from "../toast";
import { createUserAction, resetPasswordAction, updateUserAction } from "@/lib/team-actions";
import type { ActionState } from "@/lib/action-state";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/domain";

export interface AdminUser { id: number; name: string; email: string; role: Role; active: boolean }

type Dialog = { kind: "create" } | { kind: "edit"; user: AdminUser } | { kind: "reset"; user: AdminUser } | null;

export function UserAdmin({ users, selfId }: { users: AdminUser[]; selfId: number }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = () => setDialog(null);
  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button icon={Plus} onClick={() => setDialog({ kind: "create" })}>Add user</Button>
      </div>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={u.name} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.name}{u.id === selfId ? " (you)" : ""}</p>
                      <p className="truncate text-xs text-muted">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3"><Badge tone="accent">{ROLE_LABEL[u.role]}</Badge></td>
                <td className="px-4 py-3"><Badge tone={u.active ? "success" : "neutral"}>{u.active ? "Active" : "Inactive"}</Badge></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setDialog({ kind: "edit", user: u })}>Edit</Button>
                    <Button size="sm" variant="secondary" icon={KeyRound} onClick={() => setDialog({ kind: "reset", user: u })}>Reset password</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {dialog?.kind === "create" ? <UserFormModal onClose={close} /> : null}
      {dialog?.kind === "edit" ? <UserFormModal user={dialog.user} onClose={close} /> : null}
      {dialog?.kind === "reset" ? <ResetModal user={dialog.user} onClose={close} /> : null}
    </>
  );
}

/** Runs a form action and toasts / closes / refreshes on completion. */
function useFormFlow(action: (p: ActionState, f: FormData) => Promise<ActionState>, onClose: () => void) {
  const router = useRouter();
  const toast = useToast();
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, { ok: false });
  const handled = useRef<ActionState | null>(null);
  useEffect(() => {
    if (handled.current === state) return;
    handled.current = state;
    if (state.ok) {
      toast.success(state.message ?? "Saved");
      onClose();
      router.refresh();
    } else if (state.message) {
      toast.error(state.message);
    }
  }, [state, toast, router, onClose]);
  return { formAction, pending, err: state.fieldErrors ?? {} };
}

function UserFormModal({ user, onClose }: { user?: AdminUser; onClose: () => void }) {
  const { formAction, pending, err } = useFormFlow(user ? updateUserAction : createUserAction, onClose);
  const formId = "user-form";
  return (
    <Modal open onClose={onClose} title={user ? "Edit user" : "Add user"}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" form={formId} loading={pending}>{user ? "Save changes" : "Add user"}</Button>
      </>}>
      <form id={formId} action={formAction} className="space-y-4">
        {user ? <input type="hidden" name="id" value={user.id} /> : null}
        <Field label="Name" htmlFor="uf-name" error={err.name}>
          <Input id="uf-name" name="name" defaultValue={user?.name} required maxLength={100} autoFocus />
        </Field>
        <Field label="Email" htmlFor="uf-email" error={err.email}>
          <Input id="uf-email" name="email" type="email" defaultValue={user?.email} required maxLength={200} />
        </Field>
        <Field label="Role" htmlFor="uf-role" error={err.role}>
          <Select id="uf-role" name="role" defaultValue={user?.role ?? "MEMBER"}>
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </Select>
        </Field>
        {user ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={user.active} className="size-4" />
            Active (inactive users cannot sign in)
          </label>
        ) : (
          <Field label="Initial password" htmlFor="uf-pw" error={err.password} hint="At least 8 characters. Share it securely.">
            <Input id="uf-pw" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
        )}
      </form>
    </Modal>
  );
}

function ResetModal({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { formAction, pending, err } = useFormFlow(resetPasswordAction, onClose);
  const formId = "reset-form";
  return (
    <Modal open onClose={onClose} size="sm" title={`Reset password`} description={user.name}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" form={formId} loading={pending}>Reset password</Button>
      </>}>
      <form id={formId} action={formAction}>
        <input type="hidden" name="id" value={user.id} />
        <Field label="New password" htmlFor="rp-pw" error={err.password} hint="At least 8 characters.">
          <Input id="rp-pw" name="password" type="password" autoComplete="new-password" required minLength={8} autoFocus />
        </Field>
      </form>
    </Modal>
  );
}
