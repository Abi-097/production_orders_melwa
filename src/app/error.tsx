"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto mt-20 max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center">
      <h2 className="text-lg font-semibold">Something went wrong</h2>
      <p className="mt-2 text-sm text-slate-500">
        The server could not load this page. If this is a new installation, make sure
        <code className="mx-1 rounded bg-slate-100 px-1">supabase/schema.sql</code>
        has been run in the Supabase SQL editor.
      </p>
      <div className="mt-4 flex justify-center gap-2">
        <button onClick={reset} className="rounded-md bg-slate-900 px-4 py-1.5 text-sm text-white">Try again</button>
        <a href="/login" className="rounded-md border border-slate-300 px-4 py-1.5 text-sm">Sign in</a>
      </div>
    </div>
  );
}
