"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppError, SESSION_COOKIE, getToken, requireToken, rpc } from "./db";
import type { Access, ProductionOrderData, SessionUser } from "@/lib/types";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof AppError) {
      if (e.code === "NOT_AUTHENTICATED") redirect("/login");
      return { ok: false, error: e.message };
    }
    throw e; // includes Next.js redirect errors
  }
}

// ------------------------------------------------------------------ auth
export async function loginAction(_prev: unknown, formData: FormData): Promise<ActionResult> {
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const res = await run(() =>
    rpc<{ token: string; user: SessionUser }>("app_login", { p_username: username, p_password: password }),
  );
  if (!res.ok) return res;
  (await cookies()).set(SESSION_COOKIE, res.data!.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 60 * 60, // matches DB session lifetime
  });
  redirect("/");
}

export async function logoutAction() {
  const token = await getToken();
  if (token) await rpc("app_logout", { p_token: token }).catch(() => {});
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

export async function changePasswordAction(oldPassword: string, newPassword: string) {
  const token = await requireToken();
  return run(() => rpc("app_change_password", { p_token: token, p_old: oldPassword, p_new: newPassword }));
}

// ------------------------------------------------------------------ production orders
export async function saveProductionOrderAction(id: string | null, data: ProductionOrderData) {
  const token = await requireToken();
  const res = await run(() =>
    rpc<{ id: string; report_no: number }>("po_save", { p_token: token, p_id: id, p_data: data }),
  );
  if (res.ok) revalidatePath("/production-order");
  return res;
}

export async function deleteProductionOrderAction(id: string) {
  const token = await requireToken();
  const res = await run(() => rpc("po_delete", { p_token: token, p_id: id }));
  if (res.ok) revalidatePath("/production-order");
  return res;
}

// ------------------------------------------------------------------ users (super user)
export interface SaveUserInput {
  id: string | null;
  username: string;
  password: string;
  full_name: string;
  is_super: boolean;
  is_active: boolean;
  permissions: { production_order: Access; slitting_order: Access };
}

export async function saveUserAction(input: SaveUserInput) {
  const token = await requireToken();
  const res = await run(() =>
    rpc<SessionUser>("admin_save_user", {
      p_token: token,
      p_id: input.id,
      p_username: input.username,
      p_password: input.password || null,
      p_full_name: input.full_name,
      p_is_super: input.is_super,
      p_is_active: input.is_active,
      p_permissions: input.permissions,
    }),
  );
  if (res.ok) revalidatePath("/users");
  return res;
}

export async function deleteUserAction(id: string) {
  const token = await requireToken();
  const res = await run(() => rpc("admin_delete_user", { p_token: token, p_id: id }));
  if (res.ok) revalidatePath("/users");
  return res;
}
