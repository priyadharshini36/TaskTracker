/** Pure zod schema + helpers for task input. No DB / server imports. */
import { z } from "zod";
import { PRIORITIES } from "../domain";

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Use a valid date");

const optionalDate = z
  .union([isoDate, z.literal("")])
  .optional()
  .transform((v) => (v ? v : null));

const optionalId = z
  .union([z.coerce.number().int().positive(), z.literal("")])
  .optional()
  .transform((v) => (typeof v === "number" ? v : null));

export const taskInputSchema = z
  .object({
    title: z.string().trim().min(1, "Enter a title").max(200, "Title is too long (max 200)"),
    description: z.string().trim().max(5000, "Description is too long (max 5000)").default(""),
    priority: z.enum(PRIORITIES, { message: "Choose a priority" }),
    startDate: optionalDate,
    dueDate: optionalDate,
    assignedTo: optionalId,
    percentComplete: z.coerce
      .number({ message: "Enter a number from 0 to 100" })
      .int("Whole numbers only")
      .min(0, "Minimum is 0")
      .max(100, "Maximum is 100")
      .default(0),
  })
  .superRefine((v, ctx) => {
    if (v.startDate && v.dueDate && v.dueDate < v.startDate) {
      ctx.addIssue({ code: "custom", path: ["dueDate"], message: "Due date must be on or after the start date" });
    }
  });

export type TaskInput = z.infer<typeof taskInputSchema>;
