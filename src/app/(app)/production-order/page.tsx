import Link from "next/link";
import { requireFormAccess, requireToken, rpc } from "@/lib/server/db";
import { NoAccess } from "@/components/no-access";
import { formatDate, formatTotalDowntime } from "@/lib/time";
import type { ProductionOrderSummary } from "@/lib/types";

export default async function ProductionOrderListPage() {
  const { ok, access } = await requireFormAccess("production_order");
  if (!ok) return <NoAccess what="view production orders" />;
  const rows = await rpc<ProductionOrderSummary[]>("po_list", { p_token: await requireToken() });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Production Orders</h1>
          <p className="text-sm text-slate-500">Master Production Report R06 · {rows.length} report(s)</p>
        </div>
        {access === "write" && (
          <Link href="/production-order/new" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
            + New Report
          </Link>
        )}
      </div>

      {/* phones: cards */}
      <div className="space-y-2 md:hidden">
        {rows.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white px-3 py-10 text-center text-sm text-slate-400">No reports yet.</div>
        )}
        {rows.map((r) => (
          <Link
            key={r.id}
            href={`/production-order/${r.id}`}
            className="block rounded-xl border border-slate-200 bg-white p-3 active:bg-slate-50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-blue-700">#{r.report_no}</span>
              <span className="text-sm text-slate-600">{formatDate(r.report_date)}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1.5 text-xs">
              {[r.production_line, r.shift, r.product].filter(Boolean).map((t) => (
                <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">{t}</span>
              ))}
              <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">Downtime {formatTotalDowntime(r.total_downtime_min)}</span>
            </div>
            {(r.size || r.operator) && (
              <div className="mt-1.5 truncate text-sm text-slate-600">{[r.size, r.operator].filter(Boolean).join(" · ")}</div>
            )}
            <div className="mt-1 text-xs text-slate-400">
              Edited by {r.updated_by_name} · {new Date(r.updated_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
            </div>
          </Link>
        ))}
      </div>

      {/* PC: table */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              {["No.", "Date", "Line", "Shift", "Product", "Size", "Operator", "Downtime", "Last edited"].map((h) => (
                <th key={h} className="px-3 py-2 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-10 text-center text-slate-400">No reports yet.</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50">
                <td className="px-3 py-2">
                  <Link href={`/production-order/${r.id}`} className="font-mono font-medium text-blue-700 hover:underline">
                    #{r.report_no}
                  </Link>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{formatDate(r.report_date)}</td>
                <td className="px-3 py-2">{r.production_line}</td>
                <td className="px-3 py-2">{r.shift}</td>
                <td className="px-3 py-2">{r.product}</td>
                <td className="px-3 py-2">{r.size}</td>
                <td className="px-3 py-2">{r.operator}</td>
                <td className="px-3 py-2 whitespace-nowrap">{formatTotalDowntime(r.total_downtime_min)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-500">
                  {r.updated_by_name} · {new Date(r.updated_at).toLocaleString("en-GB", { dateStyle: "short", timeStyle: "short" })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
