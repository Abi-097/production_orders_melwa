import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/server/db";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-center text-xl font-bold tracking-tight">Production App</h1>
        <p className="mt-1 mb-6 text-center text-sm text-slate-500">Sign in to continue</p>
        <LoginForm />
      </div>
    </main>
  );
}
