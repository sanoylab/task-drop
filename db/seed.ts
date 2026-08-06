import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import { loadEnvConfig } from "@next/env";
import * as schema from "./schema";

// Same loader Next itself uses — see drizzle.config.ts and docs/decisions.md
// for why Node's built-in process.loadEnvFile doesn't work here.
loadEnvConfig(process.cwd());

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set (expected in .env.local or the environment)");
}

const queryClient = postgres(connectionString, { max: 1, prepare: false });
const db = drizzle(queryClient, { schema });

const PROJECT_CODE = "DEMO";

const ITEMS: Array<{
  title: string;
  description: string;
  type: (typeof schema.workItemTypeEnum.enumValues)[number];
  status: (typeof schema.workItemStatusEnum.enumValues)[number];
  priority: (typeof schema.workItemPriorityEnum.enumValues)[number];
  clientImpact: (typeof schema.clientImpactEnum.enumValues)[number];
}> = [
  {
    title: "Login button does nothing on Safari",
    description: "Tapping **Log in** on iOS Safari has no effect. Works fine on Chrome.",
    type: "bug",
    status: "new",
    priority: "high",
    clientImpact: "blocking",
  },
  {
    title: "Add a \"remember me\" checkbox",
    description: "Clients keep asking to stay logged in between visits.",
    type: "feature",
    status: "in_progress",
    priority: "medium",
    clientImpact: "nice_to_have",
  },
  {
    title: "Which browsers do we need to support?",
    description: "Trying to scope a CSS fix — need to know the target browser matrix.",
    type: "question",
    status: "needs_info",
    priority: "low",
    clientImpact: "annoying",
  },
  {
    title: "Move the search bar above the fold",
    description: "Users aren't finding search on mobile — move it up per the latest mockups.",
    type: "change",
    status: "ready_to_test",
    priority: "medium",
    clientImpact: "annoying",
  },
  {
    title: "Typo in footer copyright year",
    description: "Footer says 2024, should say the current year.",
    type: "bug",
    status: "done",
    priority: "low",
    clientImpact: "nice_to_have",
  },
  {
    title: "Add a dark theme toggle to the client portal",
    description: "Out of scope for this engagement per the statement of work.",
    type: "feature",
    status: "declined",
    priority: "low",
    clientImpact: "nice_to_have",
  },
];

async function main() {
  const existing = await db.query.projects.findFirst({
    where: eq(schema.projects.code, PROJECT_CODE),
  });

  if (existing) {
    console.log(`Seed project "${PROJECT_CODE}" already exists (${existing.id}); skipping.`);
    await queryClient.end();
    return;
  }

  await db.transaction(async (tx) => {
    const [project] = await tx
      .insert(schema.projects)
      .values({
        name: "Acme Website Redesign",
        description: "Marketing site refresh, feedback and change requests from the Acme team.",
        clientName: "Acme Corp",
        color: "#6366f1",
        code: PROJECT_CODE,
        itemSeq: ITEMS.length,
      })
      .returning();

    const insertedItems = [];
    for (const [index, item] of ITEMS.entries()) {
      const [workItem] = await tx
        .insert(schema.workItems)
        .values({
          projectId: project.id,
          shortRef: `${PROJECT_CODE}-${index + 1}`,
          title: item.title,
          description: item.description,
          type: item.type,
          status: item.status,
          priority: item.priority,
          clientImpact: item.clientImpact,
          submittedByName: "Jordan (Acme)",
          submittedByEmail: "jordan@acme.example",
          environment: { browser: "Safari", os: "iOS", viewport: "390x844" },
          closedAt: item.status === "done" || item.status === "declined" ? new Date() : null,
        })
        .returning();
      insertedItems.push(workItem);

      await tx.insert(schema.activityEvents).values({
        workItemId: workItem.id,
        type: "created",
        actor: "Jordan (Acme)",
      });
    }

    const needsInfoItem = insertedItems.find((item) => item.status === "needs_info");
    if (needsInfoItem) {
      await tx.insert(schema.comments).values({
        workItemId: needsInfoItem.id,
        authorName: "You",
        authorType: "owner",
        body: "Which browsers do you need this to work in — just evergreen, or IE11 too?",
      });
      await tx.insert(schema.activityEvents).values({
        workItemId: needsInfoItem.id,
        type: "status_change",
        actor: "You",
        fromValue: "new",
        toValue: "needs_info",
      });
    }

    console.log(`Seeded project "${project.name}" (${PROJECT_CODE}) with ${insertedItems.length} work items.`);
  });

  await queryClient.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
