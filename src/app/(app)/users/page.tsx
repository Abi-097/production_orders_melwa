import { requireToken, requireUser, rpc } from "@/lib/server/db";
import { NoAccess } from "@/components/no-access";
import { UsersManager } from "@/components/users-manager";
import type { SessionUser } from "@/lib/types";

export default async function UsersPage() {
  const me = await requireUser();
  if (!me.is_super) return <NoAccess what="manage users" />;
  const users = await rpc<SessionUser[]>("admin_list_users", { p_token: await requireToken() });
  return <UsersManager users={users} meId={me.id} />;
}
