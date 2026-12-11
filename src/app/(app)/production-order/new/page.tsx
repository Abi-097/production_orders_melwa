import { requireFormAccess } from "@/lib/server/db";
import { NoAccess } from "@/components/no-access";
import { ProductionOrderForm } from "@/components/production-order-form";

export default async function NewProductionOrderPage() {
  const { ok, user } = await requireFormAccess("production_order", "write");
  if (!ok) return <NoAccess what="create production orders" />;
  return <ProductionOrderForm record={null} canWrite submitter={user.username} />;
}
