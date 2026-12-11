"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteUserAction, saveUserAction, type SaveUserInput } from "@/lib/server/actions";
import type { Access, FormType, SessionUser } from "@/lib/types";

const FORMS: { key: FormType; label: string }[] = [
  { key: "production_order", label: "Production Order" },
  { key: "slitting_order", label: "Slitting Production Order" },
];

const blank = (): SaveUserInput => ({
  id: null, username: "", password: "", full_name: "", is_super: false, is_active: true,
  permissions: { production_order: "read", slitting_order: null },
});

export function UsersManager({ users, meId }: { users: SessionUser[]; meId: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<SaveUserInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const edit = (u: SessionUser) => {
    setError(null);
    setEditing({
      id: u.id, username: u.username, password: "", full_name: u.full_name ?? "",
      is_super: u.is_super, is_active: u.is_active,
      permissions: { production_order: u.permissions.production_order, slitting_order: u.permissions.slitting_order },
    });
  };

  const save = () => {
    if (!editing) return;
    setError(null);
    start(async () => {
      const res = await saveUserAction(editing);
      if (!res.ok) return setError(res.error);
      setEditing(null);
      router.refresh();
    });
  };

  const remove = (u: SessionUser) => {
    if (!confirm(`Delete user ${u.username}?`)) return;
    start(async () => {
      const res = await deleteUserAction(u.id);
      if (!res.ok) alert(res.error);
      router.refresh();
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Users</h1>
          <p className="text-sm text-slate-500">Create users and set read-only / write access per form.</p>
        </div>
        <button onClick={() => { setError(null); setEditing(blank()); }} className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">
          + New User
        </button>
      </div>

      {/* phones: cards */}
      <div className="space-y-2 md:hidden">
        {users.map((u) => (
          <div key={u.id} className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-mono font-semibold">
                  {u.username}
                  {u.is_super && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-sans text-xs text-amber-800">Super</span>}
                </div>
                {u.full_name && <div className="truncate text-sm text-slate-500">{u.full_name}</div>}
              </div>
              {u.is_active ? <span className="text-sm text-green-700">Active</span> : <span className="text-sm text-slate-400">Disabled</span>}
            </div>
            <dl className="mt-2 space-y-1 text-sm">
              {FORMS.map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">{f.label}</dt>
                  <dd><AccessBadge access={u.permissions[f.key]} /></dd>
                </div>
              ))}
            </dl>
            <div className="mt-3 flex gap-2">
              <button onClick={() => edit(u)} className="flex-1 rounded-md border border-slate-300 py-2 text-sm font-medium">Edit</button>
              {u.id !== meId && (
                <button onClick={() => remove(u)} disabled={pending} className="flex-1 rounded-md border border-red-300 py-2 text-sm font-medium text-red-700">Delete</button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* PC: table */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Username</th>
              <th className="px-3 py-2 font-medium">Name</th>
              {FORMS.map((f) => <th key={f.key} className="px-3 py-2 font-medium">{f.label}</th>)}
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id}>
                <td className="px-3 py-2 font-mono font-medium">
                  {u.username}
                  {u.is_super && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 font-sans text-xs text-amber-800">Super</span>}
                </td>
                <td className="px-3 py-2">{u.full_name}</td>
                {FORMS.map((f) => <td key={f.key} className="px-3 py-2"><AccessBadge access={u.permissions[f.key]} /></td>)}
                <td className="px-3 py-2">
                  {u.is_active ? <span className="text-green-700">Active</span> : <span className="text-slate-400">Disabled</span>}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap">
                  <button onClick={() => edit(u)} className="text-blue-700 hover:underline">Edit</button>
                  {u.id !== meId && (
                    <button onClick={() => remove(u)} disabled={pending} className="ml-3 text-red-600 hover:underline">Delete</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center sm:p-4" onClick={() => setEditing(null)}>
          <div className="max-h-[92dvh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold">{editing.id ? `Edit ${editing.username}` : "New user"}</h2>
            <Input label="Username" value={editing.username} onChange={(v) => setEditing({ ...editing, username: v.toUpperCase() })} />
            <Input label="Full name" value={editing.full_name} onChange={(v) => setEditing({ ...editing, full_name: v })} />
            <Input
              label={editing.id ? "New password (leave blank to keep current)" : "Password"}
              type="password"
              value={editing.password}
              onChange={(v) => setEditing({ ...editing, password: v })}
            />

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-slate-700">Form access</legend>
              {editing.is_super ? (
                <p className="text-sm text-slate-500">Super users have write access to every form.</p>
              ) : (
                FORMS.map((f) => (
                  <div key={f.key} className="flex items-center justify-between gap-3 text-sm">
                    <span>{f.label}</span>
                    <select
                      value={editing.permissions[f.key] ?? ""}
                      onChange={(e) =>
                        setEditing({ ...editing, permissions: { ...editing.permissions, [f.key]: (e.target.value || null) as Access } })
                      }
                      className="shrink-0 rounded-md border border-slate-300 px-2 py-1.5"
                    >
                      <option value="">No access</option>
                      <option value="read">Read-only</option>
                      <option value="write">Write</option>
                    </select>
                  </div>
                ))
              )}
            </fieldset>

            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <label className="flex items-center gap-2 py-1">
                <input type="checkbox" className="size-4" checked={editing.is_super} disabled={editing.id === meId} onChange={(e) => setEditing({ ...editing, is_super: e.target.checked })} />
                Super user
              </label>
              <label className="flex items-center gap-2 py-1">
                <input type="checkbox" className="size-4" checked={editing.is_active} disabled={editing.id === meId} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} />
                Active
              </label>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex gap-2 sm:justify-end">
              <button onClick={() => setEditing(null)} className="flex-1 rounded-md border border-slate-300 px-4 py-2 text-sm sm:flex-none sm:py-1.5">Cancel</button>
              <button onClick={save} disabled={pending} className="flex-1 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 sm:flex-none sm:py-1.5">
                {pending ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AccessBadge({ access }: { access: Access }) {
  if (access === "write") return <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">Write</span>;
  if (access === "read") return <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-800">Read-only</span>;
  return <span className="text-xs text-slate-400">No access</span>;
}

function Input({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <label className="block text-sm">
      <span className="text-slate-600">{label}</span>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 outline-none focus:border-slate-900" />
    </label>
  );
}
