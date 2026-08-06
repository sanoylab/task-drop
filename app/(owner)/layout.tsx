import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/auth/session";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const session = await getOwnerSession();
  if (!session) {
    redirect("/login");
  }
  return children;
}
