import { NextResponse } from "next/server";

// Every Route Handler error responds with this shape — never a raw stack
// trace or SQL error. See CLAUDE.md's engineering conventions.
export function apiError(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}
