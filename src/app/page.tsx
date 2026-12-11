import { redirect } from "next/navigation";
import { requireUser } from "@/lib/server/db";

export default async function Home() {
  const user = await requireUser();
  if (user.permissions.production_order) redirect("/production-order");
  if (user.permissions.slitting_order) redirect("/slitting-order");
  redirect(user.is_super ? "/users" : "/production-order");
}
