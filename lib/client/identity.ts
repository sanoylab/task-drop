// SPEC.md: "On first visit the client enters name and email once, kept in
// localStorage and attached to everything they submit." Storage is
// injectable (defaulting to window.localStorage) so this is Vitest-covered
// directly without a real DOM — same pattern as lib/uploads/client.ts's
// xhrFactory injection.
export type IdentityStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type ClientIdentity = { name: string; email: string };

const STORAGE_KEY = "taskdrop:identity";

function defaultStorage(): IdentityStorage | undefined {
  return typeof window !== "undefined" ? window.localStorage : undefined;
}

export function getStoredIdentity(storage: IdentityStorage | undefined = defaultStorage()): ClientIdentity | null {
  if (!storage) return null;
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === "object" &&
      "name" in parsed &&
      "email" in parsed &&
      typeof parsed.name === "string" &&
      typeof parsed.email === "string" &&
      parsed.name.trim() &&
      parsed.email.trim()
    ) {
      return { name: parsed.name, email: parsed.email };
    }
    return null;
  } catch {
    return null;
  }
}

export function storeIdentity(identity: ClientIdentity, storage: IdentityStorage | undefined = defaultStorage()): void {
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(identity));
}
