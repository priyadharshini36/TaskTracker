import { describe, expect, it } from "vitest";
import { STATUSES } from "@/lib/domain";
import {
  allowedNextStatuses, canTransition, isAllowedTransition, planStatusChange, statusForProgress, TRANSITIONS,
} from "@/lib/activity/status";
import {
  contentDisposition, extensionOf, formatBytes, isInlineSafe, MAX_ATTACHMENT_BYTES, sanitizeFileName, validateAttachment,
} from "@/lib/activity/attachments";

describe("status transitions", () => {
  it("defines rules for every status and never allows self-transitions", () => {
    for (const s of STATUSES) {
      expect(TRANSITIONS[s]).toBeDefined();
      expect(isAllowedTransition(s, s)).toBe(false);
    }
  });
  it("blocks jumping from not started to completed", () => {
    expect(isAllowedTransition("NOT_STARTED", "COMPLETED")).toBe(false);
    expect(isAllowedTransition("IN_PROGRESS", "COMPLETED")).toBe(true);
  });
  it("only edit-any roles may reopen closed tasks", () => {
    expect(canTransition("MEMBER", "COMPLETED", "IN_PROGRESS")).toBe(false);
    expect(canTransition("MANAGER", "COMPLETED", "IN_PROGRESS")).toBe(true);
    expect(canTransition("ADMIN", "CANCELLED", "NOT_STARTED")).toBe(true);
    expect(allowedNextStatuses("MEMBER", "CANCELLED")).toEqual([]);
    expect(allowedNextStatuses("MEMBER", "NOT_STARTED")).toEqual(["IN_PROGRESS", "ON_HOLD", "CANCELLED"]);
  });
});

describe("status change plan", () => {
  it("completing sets 100% and stamps completed_at", () => {
    expect(planStatusChange("IN_PROGRESS", "COMPLETED", 40)).toEqual({ status: "COMPLETED", percentComplete: 100, completedAt: "set" });
  });
  it("reopening clears completed_at and caps percent below 100", () => {
    expect(planStatusChange("COMPLETED", "IN_PROGRESS", 100)).toEqual({ status: "IN_PROGRESS", percentComplete: 99, completedAt: "clear" });
  });
  it("other moves keep percent and completed_at", () => {
    expect(planStatusChange("IN_PROGRESS", "ON_HOLD", 30)).toEqual({ status: "ON_HOLD", percentComplete: 30, completedAt: "keep" });
  });
  it("progress starts a not-started task only", () => {
    expect(statusForProgress("NOT_STARTED", 10)).toBe("IN_PROGRESS");
    expect(statusForProgress("NOT_STARTED", 0)).toBe("NOT_STARTED");
    expect(statusForProgress("ON_HOLD", 50)).toBe("ON_HOLD");
  });
});

describe("attachment policy", () => {
  it("sanitises path traversal and reserved names", () => {
    expect(sanitizeFileName("../../etc/passwd")).toBe("passwd");
    expect(sanitizeFileName("C:\\temp\\rep<ort>.pdf")).toBe("report.pdf");
    expect(sanitizeFileName("..hidden.txt")).toBe("hidden.txt");
    expect(sanitizeFileName("con.txt")).toBe("_con.txt");
    expect(sanitizeFileName("")).toBe("file");
    expect(sanitizeFileName("a".repeat(300) + ".pdf").length).toBeLessThanOrEqual(120);
    expect(extensionOf(sanitizeFileName("a".repeat(300) + ".pdf"))).toBe("pdf");
  });
  it("validates size and type, deriving mime from extension", () => {
    expect(validateAttachment({ name: "a.pdf", size: 10 })).toEqual({ ok: true, fileName: "a.pdf", mime: "application/pdf" });
    expect(validateAttachment({ name: "a.exe", size: 10 }).ok).toBe(false);
    expect(validateAttachment({ name: "a.html", size: 10 }).ok).toBe(false);
    expect(validateAttachment({ name: "noext", size: 10 }).ok).toBe(false);
    expect(validateAttachment({ name: "a.pdf", size: 0 }).ok).toBe(false);
    expect(validateAttachment({ name: "a.pdf", size: MAX_ATTACHMENT_BYTES + 1 }).ok).toBe(false);
    expect(validateAttachment({ name: "a.pdf", size: MAX_ATTACHMENT_BYTES }).ok).toBe(true);
  });
  it("only previews safe types inline", () => {
    expect(isInlineSafe("image/png")).toBe(true);
    expect(isInlineSafe("text/html")).toBe(false);
    expect(isInlineSafe("image/svg+xml")).toBe(false);
  });
  it("builds a safe Content-Disposition and formats sizes", () => {
    const h = contentDisposition('na"me é.pdf', false);
    expect(h).toContain("attachment;");
    expect(h).toContain("filename*=UTF-8''na%22me%20%C3%A9.pdf");
    expect(h).not.toMatch(/filename="[^"]*"[^;]*"/);
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
  });
});
