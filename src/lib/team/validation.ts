import { z } from "zod";
import { ROLES } from "../domain";

const name = z.string().trim().min(1, "Enter a name").max(100, "Name is too long");
const email = z.string().trim().toLowerCase().min(1, "Enter an email").email("Enter a valid email").max(200);
const role = z.enum(ROLES, { message: "Choose a role" });
export const passwordSchema = z.string().min(8, "Use at least 8 characters").max(128, "Password is too long");

export const createUserSchema = z.object({ name, email, role, password: passwordSchema });

export const updateUserSchema = z.object({
  id: z.coerce.number().int().positive(),
  name, email, role,
  active: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

export const resetPasswordSchema = z.object({
  id: z.coerce.number().int().positive(),
  password: passwordSchema,
});

export const bulkAssignSchema = z.object({
  assigneeId: z.number().int().positive(),
  taskIds: z.array(z.number().int().positive()).min(1, "Select at least one task").max(200, "Too many tasks selected"),
});
