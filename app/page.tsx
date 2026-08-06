import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandMark } from "@/components/app-shell";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-2.5 p-6">
        <BrandMark />
        <span className="title-face text-lg">TaskDrop</span>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-lg space-y-6 text-center">
          <h1 className="title-face text-5xl text-balance sm:text-6xl">
            Client feedback that never turns into an email thread.
          </h1>
          <p className="text-lg text-muted-foreground text-pretty">
            Share one link. Your client reports what&apos;s broken — with screenshots and voice notes
            — and watches it get fixed. No accounts, no logins, no chasing.
          </p>
          <Link href="/login" className={cn(buttonVariants({ size: "lg" }), "h-11 px-6 text-base")}>
            Sign in
            <ArrowRight className="size-4" />
          </Link>
        </div>
      </main>
    </div>
  );
}
