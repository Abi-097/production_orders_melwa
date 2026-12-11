import { requireUser } from "@/lib/server/db";
import { ChangePasswordForm } from "@/components/change-password-form";

export default async function AccountPage() {
  const user = await requireUser();
  const label = (a: string | null) => (a === "write" ? "Read & write" : a === "read" ? "Read-only" : "No access");
  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-lg font-bold">{user.username}</h1>
        {user.full_name && <p className="text-sm text-slate-500">{user.full_name}</p>}
        <dl className="mt-4 grid grid-cols-2 gap-y-1 text-sm">
          <dt className="text-slate-500">Production Order</dt><dd>{label(user.permissions.production_order)}</dd>
          <dt className="text-slate-500">Slitting Production Order</dt><dd>{label(user.permissions.slitting_order)}</dd>
        </dl>
      </div>
      <ChangePasswordForm />
    </div>
  );
}
