// Shared by Route Handler / requireProjectAccess tests that mock
// next/headers' cookies() (which throws outside a live Next.js request
// context). Each test file still needs its own `vi.mock("next/headers", ...)`
// call — Vitest mocks are per test file — but they all read/write this same
// Map shape.
export const cookieStore = new Map<string, string>();
