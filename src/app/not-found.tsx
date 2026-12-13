import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/** Shown for any address that is not a page of the app. */
export default function NotFound() {
  return (
    <main className="px-4 py-16 text-center sm:px-6 lg:px-8">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">
        Page not found
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        This address is not a page of the app.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to places
      </Link>
    </main>
  );
}
