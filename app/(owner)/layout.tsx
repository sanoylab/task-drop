import { redirect } from "next/navigation";
import { QueryProvider } from "@/components/query-provider";
import { Toaster } from "@/components/toaster";
import { ToastProvider } from "@/components/ui/toast";
import { getOwnerSession } from "@/lib/auth/session";

export default async function OwnerLayout({ children }: { children: React.ReactNode }) {
  const session = await getOwnerSession();
  if (!session) {
    redirect("/login");
  }
  return (
    <QueryProvider>
      <ToastProvider>
        {children}
        <Toaster />
      </ToastProvider>
    </QueryProvider>
  );
}
