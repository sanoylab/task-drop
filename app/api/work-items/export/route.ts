import { apiError } from "@/lib/api/errors";
import { getOwnerSession } from "@/lib/auth/session";
import { boardFilterSchema } from "@/lib/workItems/schemas";
import { buildExportRows, toCsv, toMarkdown } from "@/lib/workItems/export";

// Owner-only, same filter shape as GET /api/work-items — export always
// reflects "the current filtered view" (SPEC.md), never a separate export
// config.
export async function GET(request: Request) {
  const session = await getOwnerSession();
  if (!session) return apiError(401, "Not signed in.");

  const url = new URL(request.url);
  const format = url.searchParams.get("format");
  if (format !== "csv" && format !== "md") {
    return apiError(400, "format must be csv or md.");
  }

  const parsed = boardFilterSchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    return apiError(400, "Invalid filters.");
  }

  const rows = await buildExportRows(parsed.data, url.origin);
  const body = format === "csv" ? toCsv(rows) : toMarkdown(rows);
  const contentType = format === "csv" ? "text/csv" : "text/markdown";

  return new Response(body, {
    headers: {
      "Content-Type": `${contentType}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="task-drop-export.${format}"`,
    },
  });
}
