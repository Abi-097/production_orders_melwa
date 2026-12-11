export function NoAccess({ what }: { what: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
      <h2 className="text-lg font-semibold">No access</h2>
      <p className="mt-2 text-sm text-slate-500">
        You don&apos;t have permission to {what}. Ask the super user to grant you access.
      </p>
    </div>
  );
}
