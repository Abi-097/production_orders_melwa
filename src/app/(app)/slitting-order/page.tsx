import { requireFormAccess } from "@/lib/server/db";
import { NoAccess } from "@/components/no-access";

export default async function SlittingOrderPage() {
  const { ok, access } = await requireFormAccess("slitting_order");
  if (!ok) return <NoAccess what="view slitting production orders" />;
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
      <h2 className="text-lg font-semibold">Slitting Production Order</h2>
      <p className="mt-2 text-sm text-slate-500">
        This form&apos;s layout hasn&apos;t been defined yet. Access for this tab is already managed in Users
        (your access: <b>{access}</b>).
      </p>
    </div>
  );
}
