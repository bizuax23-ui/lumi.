import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { env, storageDriver } from "@/server/env";

export interface StorageProvider {
  readonly name: "local" | "supabase";
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(keys: string[]): Promise<void>;
  /** Deletes every object under a folder (used for account deletion). */
  removePrefix(prefix: string): Promise<void>;
  /** Direct browser upload target (Supabase only). */
  createUploadTarget?(key: string): Promise<{ url: string; token: string }>;
}

const SAFE_KEY = /^[a-zA-Z0-9/_\-.]+$/;
function assertKey(key: string) {
  if (!SAFE_KEY.test(key) || key.includes("..") || key.startsWith("/")) throw new Error("Invalid storage key");
}

class LocalStorage implements StorageProvider {
  readonly name = "local" as const;
  private resolve(key: string) {
    assertKey(key);
    const full = path.resolve(env.localStorageDir, key);
    if (!full.startsWith(env.localStorageDir + path.sep)) throw new Error("Invalid storage key");
    return full;
  }
  async put(key: string, data: Buffer) {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  }
  async get(key: string) {
    return fs.readFile(this.resolve(key));
  }
  async remove(keys: string[]) {
    await Promise.all(keys.map((k) => fs.rm(this.resolve(k), { force: true })));
  }
  async removePrefix(prefix: string) {
    await fs.rm(this.resolve(prefix.replace(/\/+$/, "")), { recursive: true, force: true });
  }
}

class SupabaseStorage implements StorageProvider {
  readonly name = "supabase" as const;
  private clientPromise: Promise<import("@supabase/supabase-js").SupabaseClient> | null = null;
  private bucketReady = false;

  private async client() {
    if (!this.clientPromise) {
      this.clientPromise = import("@supabase/supabase-js").then(({ createClient }) =>
        createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        }),
      );
    }
    const c = await this.clientPromise;
    if (!this.bucketReady) {
      const { data } = await c.storage.getBucket(env.supabaseBucket);
      if (!data) {
        // Private bucket: files are only served through authenticated app routes.
        await c.storage.createBucket(env.supabaseBucket, { public: false, fileSizeLimit: "30MB" });
      }
      this.bucketReady = true;
    }
    return c;
  }
  async put(key: string, data: Buffer, contentType: string) {
    assertKey(key);
    const c = await this.client();
    const { error } = await c.storage.from(env.supabaseBucket).upload(key, data, { contentType, upsert: true });
    if (error) throw new Error(`Supabase upload failed: ${error.message}`);
  }
  async get(key: string) {
    assertKey(key);
    const c = await this.client();
    const { data, error } = await c.storage.from(env.supabaseBucket).download(key);
    if (error || !data) throw new Error(`Supabase download failed: ${error?.message ?? "no data"}`);
    return Buffer.from(await data.arrayBuffer());
  }
  async remove(keys: string[]) {
    if (!keys.length) return;
    keys.forEach(assertKey);
    const c = await this.client();
    await c.storage.from(env.supabaseBucket).remove(keys);
  }
  async removePrefix(prefix: string) {
    assertKey(prefix);
    const c = await this.client();
    const bucket = c.storage.from(env.supabaseBucket);
    const walk = async (dir: string): Promise<string[]> => {
      const { data } = await bucket.list(dir, { limit: 1000 });
      const out: string[] = [];
      for (const item of data ?? []) {
        const full = `${dir}/${item.name}`;
        if (item.id) out.push(full);
        else out.push(...(await walk(full)));
      }
      return out;
    };
    const keys = await walk(prefix.replace(/\/+$/, ""));
    for (let i = 0; i < keys.length; i += 500) await bucket.remove(keys.slice(i, i + 500));
  }
  async createUploadTarget(key: string) {
    assertKey(key);
    const c = await this.client();
    const { data, error } = await c.storage.from(env.supabaseBucket).createSignedUploadUrl(key, { upsert: true });
    if (error || !data) throw new Error(`Could not create upload URL: ${error?.message}`);
    return { url: data.signedUrl, token: data.token };
  }
}

let instance: StorageProvider | null = null;
export function getStorage(): StorageProvider {
  if (storageDriver() === "local" && process.env.VERCEL)
    throw new Error("En Vercel configura SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY: el disco del servidor no es persistente.");
  if (!instance) instance = storageDriver() === "supabase" ? new SupabaseStorage() : new LocalStorage();
  return instance;
}
