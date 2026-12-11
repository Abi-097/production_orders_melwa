"use client";

import { useState, useTransition } from "react";
import { changePasswordAction } from "@/lib/server/actions";

export function ChangePasswordForm() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="space-y-3 rounded-xl border border-slate-200 bg-white p-6"
      action={(fd) => {
        const oldPw = String(fd.get("old"));
        const newPw = String(fd.get("new"));
        if (newPw !== String(fd.get("confirm"))) return setMsg({ ok: false, text: "New passwords do not match." });
        start(async () => {
          const res = await changePasswordAction(oldPw, newPw);
          setMsg(res.ok ? { ok: true, text: "Password changed." } : { ok: false, text: res.error });
        });
      }}
    >
      <h2 className="font-semibold">Change password</h2>
      {[["old", "Current password"], ["new", "New password"], ["confirm", "Confirm new password"]].map(([n, l]) => (
        <label key={n} className="block text-sm">
          <span className="text-slate-600">{l}</span>
          <input name={n} type="password" required className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 outline-none focus:border-slate-900" />
        </label>
      ))}
      {msg && <p className={`text-sm ${msg.ok ? "text-green-700" : "text-red-600"}`}>{msg.text}</p>}
      <button disabled={pending} className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50">
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}
