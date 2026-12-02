/** Pure attachment policy: limits, allowed types and filename sanitising. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_TASK = 25;

const ALLOWED_EXT: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  webp: "image/webp", txt: "text/plain", csv: "text/csv", md: "text/markdown",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip", json: "application/json",
};

export const ALLOWED_EXTENSIONS = Object.keys(ALLOWED_EXT);

/** Types that are safe to render inline in the browser. Everything else is forced to download. */
const INLINE_SAFE = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp", "text/plain"]);

export function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

/** Strips paths, control/reserved characters and leading dots; keeps the extension. */
export function sanitizeFileName(raw: string): string {
  let name = raw.split(String.fromCharCode(92)).join("/").split("/").pop() ?? "";
  name = name.normalize("NFKC").replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").replace(/\s+/g, " ").trim();
  name = name.replace(/^\.+/, "").replace(/[. ]+$/, "");
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(name)) name = `_${name}`;
  if (name.length > 120) {
    const ext = extensionOf(name);
    const base = name.slice(0, name.length - (ext ? ext.length + 1 : 0));
    name = base.slice(0, 120 - (ext ? ext.length + 1 : 0)) + (ext ? `.${ext}` : "");
  }
  return name || "file";
}

export type AttachmentCheck = { ok: true; fileName: string; mime: string } | { ok: false; error: string };

/** The MIME type is derived from the extension, never trusted from the client. */
export function validateAttachment(file: { name: string; size: number }): AttachmentCheck {
  if (file.size <= 0) return { ok: false, error: "That file is empty." };
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: `Files must be ${MAX_ATTACHMENT_BYTES / 1024 / 1024} MB or smaller.` };
  }
  const fileName = sanitizeFileName(file.name);
  const mime = ALLOWED_EXT[extensionOf(fileName)];
  if (!mime) return { ok: false, error: `Unsupported file type. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}.` };
  return { ok: true, fileName, mime };
}

export function isInlineSafe(mime: string): boolean {
  return INLINE_SAFE.has(mime);
}

/** RFC 6266 Content-Disposition with an ASCII fallback and UTF-8 filename*. */
export function contentDisposition(fileName: string, inline: boolean): string {
  const ascii = fileName.replace(/[^ -~]|["%;]|[\\]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

