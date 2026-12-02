import { CheckSquare } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="inline-flex size-12 items-center justify-center rounded-xl bg-accent text-accent-fg"><CheckSquare className="size-7" /></span>
          <h1 className="text-2xl font-semibold tracking-tight">Task Tracker</h1>
          <p className="text-sm text-muted">Sign in to continue</p>
        </div>
        <LoginForm next={next} />
      </div>
    </main>
  );
}
