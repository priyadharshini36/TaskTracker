import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-semibold">Page not found</h1>
      <p className="text-sm text-muted">The page you are looking for does not exist or you do not have access to it.</p>
      <Link href="/" className="text-sm font-medium text-primary underline">Back to dashboard</Link>
    </div>
  );
}
