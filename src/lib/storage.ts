/** File storage behind an interface so local disk can be swapped for S3/Blob later. */
import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export interface FileStorage {
  /** Persists bytes and returns an opaque storage key. */
  put(data: Buffer): Promise<string>;
  get(key: string): Promise<Buffer>;
  /** Idempotent: missing files are ignored. */
  delete(key: string): Promise<void>;
}

const KEY_RE = /^[0-9a-f]{2}\/[0-9a-f-]{36}$/;

export class LocalDiskStorage implements FileStorage {
  constructor(private readonly root: string) {}

  private resolve(key: string): string {
    if (!KEY_RE.test(key)) throw new Error("Invalid storage key");
    const full = path.resolve(this.root, key);
    if (!full.startsWith(path.resolve(this.root) + path.sep)) throw new Error("Invalid storage key");
    return full;
  }

  async put(data: Buffer): Promise<string> {
    const id = randomUUID();
    const key = `${id.slice(0, 2)}/${id}`;
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data, { flag: "wx" });
    return key;
  }

  get(key: string): Promise<Buffer> {
    return readFile(this.resolve(key));
  }

  async delete(key: string): Promise<void> {
    try { await unlink(this.resolve(key)); } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    }
  }
}

let instance: FileStorage | null = null;
export function getStorage(): FileStorage {
  instance ??= new LocalDiskStorage(path.resolve(process.cwd(), process.env.STORAGE_DIR || "./storage", "attachments"));
  return instance;
}
