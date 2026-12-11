import { notFound } from "next/navigation";
import { AppError, requireFormAccess, requireToken, rpc } from "@/lib/server/db";
import { NoAccess } from "@/components/no-access";
import { ProductionOrderForm } from "@/components/production-order-form";
import type { ProductionOrderRecord } from "@/lib/types";

export default async function ProductionOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { ok, access, user } = await requireFormAccess("production_order");
  if (!ok) return <NoAccess what="view production orders" />;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  let record: ProductionOrderRecord;
  try {
    record = await rpc<ProductionOrderRecord>("po_get", { p_token: await requireToken(), p_id: id });
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_FOUND") notFound();
    throw e;
  }
  return <ProductionOrderForm record={record} canWrite={access === "write"} submitter={user.username} />;
}
