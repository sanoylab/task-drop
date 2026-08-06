import { IdentityGate } from "@/components/client/identity-gate";
import { SubmitWorkItemForm } from "@/components/client/submit-work-item-form";
import { resolveClientEntry } from "@/lib/accessLinks/entry";

export default async function NewWorkItemPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { project } = await resolveClientEntry(token);

  return (
    <IdentityGate>
      <SubmitWorkItemForm projectId={project.id} token={token} />
    </IdentityGate>
  );
}
