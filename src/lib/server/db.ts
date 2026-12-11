import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import type { FormType, SessionUser } from "@/lib/types";

export const SESSION_COOKIE = "po_session";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: "Invalid username or password.",
  NOT_AUTHENTICATED: "Your session has expired. Please sign in again.",
  FORBIDDEN: "You do not have permission to do that.",
  NOT_FOUND: "Record not found.",
  USERNAME_REQUIRED: "Username is required.",
  USERNAME_TAKEN: "That username is already taken.",
  PASSWORD_TOO_SHORT: "Password must be at least 4 characters.",
  CANNOT_DEMOTE_SELF: "You cannot remove your own super user or active status.",
  CANNOT_DELETE_SELF: "You cannot delete your own account.",
};

export class AppError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

/** Call a Postgres RPC function and map its error codes to friendly messages. */
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const code = Object.keys(ERROR_MESSAGES).find((c) => error.message?.includes(c));
    if (code) throw new AppError(code, ERROR_MESSAGES[code]);
    if (error.code === "PGRST202" || error.message?.includes("Could not find the function")) {
      throw new AppError("SETUP", "Database is not set up yet. Run supabase/schema.sql in the Supabase SQL editor.");
    }
    console.error(`[rpc ${fn}]`, error);
    throw new AppError("UNKNOWN", error.message || "Unexpected database error.");
  }
  return data as T;
}

export async function getToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

/** Current user, or null when not signed in / session expired. Deduped per request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = await getToken();
  if (!token) return null;
  try {
    return await rpc<SessionUser>("app_me", { p_token: token });
  } catch (e) {
    if (e instanceof AppError && e.code === "NOT_AUTHENTICATED") return null;
    throw e;
  }
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireFormAccess(form: FormType, need: "read" | "write" = "read") {
  const user = await requireUser();
  const access = user.permissions[form];
  const ok = need === "read" ? !!access : access === "write";
  return { user, access, ok };
}

/** Token for use inside server actions; redirects to login if missing. */
export async function requireToken(): Promise<string> {
  const token = await getToken();
  if (!token) redirect("/login");
  return token;
}
