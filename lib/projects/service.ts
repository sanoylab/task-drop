import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { projects } from "@/db/schema";
import { generateUniqueProjectCode } from "./code";
import type { CreateProjectInput, UpdateProjectInput } from "./schemas";

export async function listProjects() {
  return db.query.projects.findMany({
    where: isNull(projects.deletedAt),
    orderBy: [desc(projects.createdAt)],
  });
}

export async function getProject(id: string) {
  return db.query.projects.findFirst({
    where: and(eq(projects.id, id), isNull(projects.deletedAt)),
  });
}

export async function createProject(input: CreateProjectInput) {
  const code = await generateUniqueProjectCode(input.name);
  const [project] = await db
    .insert(projects)
    .values({
      name: input.name,
      description: input.description,
      clientName: input.clientName,
      color: input.color,
      code,
    })
    .returning();
  return project;
}

export async function updateProject(id: string, input: UpdateProjectInput) {
  const { archived, ...fields } = input;
  const [project] = await db
    .update(projects)
    .set({
      ...fields,
      ...(archived === true ? { archivedAt: new Date() } : {}),
      ...(archived === false ? { archivedAt: null } : {}),
    })
    .where(and(eq(projects.id, id), isNull(projects.deletedAt)))
    .returning();
  return project;
}
