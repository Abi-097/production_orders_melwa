"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DEPARTMENTS, DEPARTMENT_NAMES } from "@/lib/departments";
import { formatDuration, formatTotalDowntime, minutesBetween } from "@/lib/time";
import {
  BLADE_TYPES, MACHINE_LINES, MAX_SIZES, PRODUCTS, SAW_LINES, SHIFTS, SHIFT_IN_CHARGE,
  emptyDamageCol, emptyProdCol, emptyProductionOrder, newDelayRow, numberOnly,
  type DamageColumn, type DelayRow, type ProductionColumn,
  type ProductionOrderData, type ProductionOrderRecord,
} from "@/lib/types";
import { deleteProductionOrderAction, saveProductionOrderAction } from "@/lib/server/actions";
import { ProductionOrderPrint } from "./production-order-print";

const CUSTOM = "__custom__";

interface Props {
  record: ProductionOrderRecord | null;
  canWrite: boolean;
  submitter: string;
}

export function ProductionOrderForm({ record, canWrite, submitter }: Props) {
  const router = useRouter();
  const [data, setData] = useState<ProductionOrderData>(() => {
    const base = emptyProductionOrder();
    if (!record) return base;
    const d = { ...base, ...record.data, saw: { ...base.saw, ...record.data.saw } };
    if (!d.delays?.length) d.delays = [newDelayRow()];
    // same number of production + damage columns; thickness/length stored as plain numbers
    const n = Math.max(d.production?.length ?? 0, d.damage?.length ?? 0, 1);
    d.production = Array.from({ length: n }, (_, i) => {
      const c = { ...emptyProdCol(), ...d.production?.[i] };
      return { ...c, thickness: numberOnly(c.thickness), length: numberOnly(c.length) };
    });
    d.damage = Array.from({ length: n }, (_, i) => ({ ...emptyDamageCol(), ...d.damage?.[i] }));
    return d;
  });
  const [customRows, setCustomRows] = useState<Set<string>>(() => {
    // rows whose saved explanation isn't in the department's list are shown as free text
    const s = new Set<string>();
    for (const r of record?.data.delays ?? []) {
      if (r.explanation && !(DEPARTMENTS[r.department] ?? []).includes(r.explanation)) s.add(r.id);
    }
    return s;
  });
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const ro = !canWrite;

  const totalDowntime = useMemo(
    () => data.delays.reduce((sum, r) => sum + minutesBetween(r.from, r.to), 0),
    [data.delays],
  );

  // ---------------------------------------------------------------- updaters
  const set = <K extends keyof ProductionOrderData>(key: K, value: ProductionOrderData[K]) =>
    setData((d) => ({ ...d, [key]: value }));

  const setProd = (i: number, key: keyof ProductionColumn, value: string) =>
    setData((d) => ({ ...d, production: d.production.map((c, j) => (j === i ? { ...c, [key]: value } : c)) }));

  const setDamage = (i: number, key: keyof DamageColumn, value: string) =>
    setData((d) => ({ ...d, damage: d.damage.map((c, j) => (j === i ? { ...c, [key]: value } : c)) }));

  const addSize = () =>
    setData((d) => ({ ...d, production: [...d.production, emptyProdCol()], damage: [...d.damage, emptyDamageCol()] }));

  const removeSize = (i: number) => {
    const name = data.production[i].sizeHeader || `size ${i + 1}`;
    if (!confirm(`Remove the "${name}" column from Production and Damage details?`)) return;
    setData((d) => ({
      ...d,
      production: d.production.filter((_, j) => j !== i),
      damage: d.damage.filter((_, j) => j !== i),
    }));
  };

  const setSaw = (key: keyof ProductionOrderData["saw"], value: string) =>
    setData((d) => ({ ...d, saw: { ...d.saw, [key]: value } }));

  const setDelay = (id: string, patch: Partial<DelayRow>) =>
    setData((d) => ({ ...d, delays: d.delays.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));

  const setCustom = (id: string, on: boolean) =>
    setCustomRows((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });

  // ---------------------------------------------------------------- save / delete
  function save() {
    setMessage(null);
    const delays = data.delays.filter((r) => r.from || r.to || r.department || r.explanation);
    const errors: string[] = [];
    if (!data.date) errors.push("Date is required.");
    if (!data.productionLine) errors.push("Select a production line.");
    if (!data.shift) errors.push("Select a shift.");
    if (!data.product) errors.push("Select a product.");
    delays.forEach((r, i) => {
      if (!r.from || !r.to) errors.push(`Delay row ${i + 1}: both From and To times are required.`);
      if (!r.department) errors.push(`Delay row ${i + 1}: select a department.`);
    });
    if (errors.length) {
      setMessage({ type: "error", text: errors.join(" ") });
      return;
    }
    const payload: ProductionOrderData = { ...data, delays, totalDowntimeMin: totalDowntime };
    startTransition(async () => {
      const res = await saveProductionOrderAction(record?.id ?? null, payload);
      if (!res.ok) {
        setMessage({ type: "error", text: res.error });
        return;
      }
      if (!record) {
        router.replace(`/production-order/${res.data!.id}`);
      } else {
        setMessage({ type: "ok", text: "Saved." });
        router.refresh();
      }
    });
  }

  function remove() {
    if (!record || !confirm(`Delete report #${record.report_no}? This cannot be undone.`)) return;
    startTransition(async () => {
      const res = await deleteProductionOrderAction(record.id);
      if (!res.ok) setMessage({ type: "error", text: res.error });
      else router.replace("/production-order");
    });
  }

  // ---------------------------------------------------------------- delay row pieces (shared by table + mobile cards)
  const timeInput = (r: DelayRow, key: "from" | "to") => (
    <input type="time" value={r[key]} disabled={ro} onChange={(e) => setDelay(r.id, { [key]: e.target.value })} className={timeCls} />
  );

  const durationCell = (r: DelayRow) => {
    const mins = minutesBetween(r.from, r.to);
    if (mins <= 0) return null;
    return (
      <>
        <div className="font-mono font-bold">{formatDuration(mins)}</div>
        <div className="font-mono text-[10px] text-slate-500">({mins} min)</div>
      </>
    );
  };

  const departmentSelect = (r: DelayRow) => (
    <select
      value={r.department}
      disabled={ro}
      onChange={(e) => {
        setDelay(r.id, { department: e.target.value, explanation: "" });
        setCustom(r.id, false);
      }}
      className={selectCls}
    >
      <option value="">Select…</option>
      {DEPARTMENT_NAMES.map((d) => <option key={d} value={d}>{d}</option>)}
      {r.department && !DEPARTMENTS[r.department] && <option value={r.department}>{r.department}</option>}
    </select>
  );

  const explanationField = (r: DelayRow) =>
    customRows.has(r.id) ? (
      <>
        <input
          value={r.explanation}
          disabled={ro}
          placeholder="Type explanation…"
          onChange={(e) => setDelay(r.id, { explanation: e.target.value })}
          className={`${selectCls} min-w-0 flex-1`}
        />
        {!ro && (
          <button type="button" title="Back to list" onClick={() => { setCustom(r.id, false); setDelay(r.id, { explanation: "" }); }} className="no-print px-2 py-1 text-slate-400 hover:text-slate-700">
            ↺
          </button>
        )}
      </>
    ) : (
      <select
        value={r.explanation}
        disabled={ro || !r.department}
        onChange={(e) => {
          if (e.target.value === CUSTOM) {
            setCustom(r.id, true);
            setDelay(r.id, { explanation: "" });
          } else setDelay(r.id, { explanation: e.target.value });
        }}
        className={`${selectCls} min-w-0 flex-1`}
      >
        <option value="">{r.department ? "Select…" : "Choose department first"}</option>
        {(DEPARTMENTS[r.department] ?? []).map((x) => <option key={x} value={x}>{x}</option>)}
        {r.department && <option value={CUSTOM}>Other (custom)…</option>}
      </select>
    );

  const removeButton = (r: DelayRow) =>
    ro ? null : (
      <button
        type="button"
        title="Remove row"
        aria-label="Remove delay row"
        onClick={() => setData((d) => ({ ...d, delays: d.delays.length > 1 ? d.delays.filter((x) => x.id !== r.id) : [newDelayRow()] }))}
        className="no-print px-2 py-1 text-slate-300 hover:text-red-600"
      >
        ✕
      </button>
    );

  // ---------------------------------------------------------------- render
  const sizeCount = data.production.length;
  const wide = sizeCount > 2; // more than 2 sizes: let the tables scroll sideways on phones
  const labelPct = sizeCount <= 2 ? 29 : Math.max(16, 29 - (sizeCount - 2) * 4);

  return (
    <div className="space-y-4">
      {/* toolbar */}
      <div className="no-print sticky top-0 z-20 -mx-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/95 px-3 py-2 backdrop-blur sm:mx-0 sm:border-0 sm:px-0">
        <Link href="/production-order" className="py-1.5 text-sm text-slate-600 hover:text-slate-900">
          ← Back<span className="hidden sm:inline"> to list</span>
        </Link>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {ro && <span className="rounded bg-slate-200 px-2 py-1 text-xs font-medium text-slate-700">Read-only</span>}
          <button type="button" onClick={() => window.print()} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50">
            Print
          </button>
          {record && canWrite && (
            <button type="button" onClick={remove} disabled={pending} className="rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">
              Delete
            </button>
          )}
          {canWrite && (
            <button type="button" onClick={save} disabled={pending} className="rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50">
              {pending ? "Saving…" : record ? "Save changes" : "Submit report"}
            </button>
          )}
        </div>
      </div>
      {message && (
        <div className={`no-print rounded-md px-3 py-2 text-sm ${message.type === "ok" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
          {message.text}
        </div>
      )}

      {/* ============================ report sheet ============================ */}
      <div className="mx-auto max-w-[900px] print:hidden rounded-xl border border-slate-200 bg-white px-3 py-5 text-[13px] text-slate-900 shadow-sm sm:px-8 sm:py-8">
        <h1 className="mb-4 text-center text-lg font-bold tracking-wide sm:mb-6 sm:text-2xl">MASTER PRODUCTION REPORT R06</h1>

        {/* header */}
        <div className="grid grid-cols-1 gap-x-6 gap-y-2 border-y border-slate-800 py-4 md:grid-cols-2">
          <div className="space-y-2">
            <Row label="Date">
              <input type="date" value={data.date} disabled={ro} onChange={(e) => set("date", e.target.value)} className={`${fieldCls} font-mono`} />
            </Row>
            <Row label="Production Line">
              <OptionPicker options={MACHINE_LINES} value={data.productionLine} onChange={(v) => set("productionLine", v)} disabled={ro} mono />
            </Row>
            <Row label="Operator">
              <TextField value={data.operator} onChange={(v) => set("operator", v)} disabled={ro} />
            </Row>
            <Row label="Operational Time">
              <TextField value={data.operationalTime} onChange={(v) => set("operationalTime", v)} disabled={ro} mono placeholder="08:00PM - 06:00AM" />
            </Row>
            <Row label="Size">
              <TextField value={data.size} onChange={(v) => set("size", v)} disabled={ro} />
            </Row>
          </div>
          <div className="space-y-2">
            <Row label="Shift">
              <OptionPicker options={SHIFTS} value={data.shift} onChange={(v) => set("shift", v)} disabled={ro} />
            </Row>
            <Row label="Avg. Mill Speed">
              <TextField value={data.avgMillSpeed} onChange={(v) => set("avgMillSpeed", v)} disabled={ro} mono placeholder="m/min" />
            </Row>
            <Row label="Shift Duration">
              <TextField value={data.shiftDuration} onChange={(v) => set("shiftDuration", v)} disabled={ro} mono />
            </Row>
            <Row label="Product">
              <OptionPicker options={PRODUCTS} value={data.product} onChange={(v) => set("product", v)} disabled={ro} />
            </Row>
          </div>
        </div>

        {/* production details — one pair of columns per size */}
        <div className="mt-3 overflow-x-auto">
          <table className={tableCls} style={wide ? { minWidth: 110 + sizeCount * 150 } : undefined}>
            <colgroup>
              <col style={{ width: `${labelPct}%` }} />
              {data.production.flatMap((_, i) => [<col key={`a${i}`} />, <col key={`b${i}`} />])}
            </colgroup>
            <thead>
              <tr><th colSpan={1 + 2 * sizeCount} className={titleCls}>PRODUCTION DETAILS</th></tr>
            </thead>
            <tbody>
              <tr>
                <td className={labelCls}>Parameters</td>
                {data.production.map((c, i) => (
                  <td key={i} colSpan={2} className={cellCls}>
                    <div className="flex items-center">
                      <CellInput value={c.sizeHeader} onChange={(v) => setProd(i, "sizeHeader", v)} disabled={ro} bold placeholder={`Size ${i + 1}`} />
                      {!ro && sizeCount > 1 && (
                        <button type="button" title="Remove this size" aria-label={`Remove size ${i + 1}`} onClick={() => removeSize(i)} className="shrink-0 px-1.5 py-1 text-slate-300 hover:text-red-600">
                          ✕
                        </button>
                      )}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <td className={labelCls}>Thickness &amp; Length</td>
                {data.production.flatMap((c, i) => [
                  <td key={`t${i}`} className={cellCls}><UnitInput value={c.thickness} unit="MM" onChange={(v) => setProd(i, "thickness", v)} disabled={ro} /></td>,
                  <td key={`l${i}`} className={cellCls}><UnitInput value={c.length} unit="M" onChange={(v) => setProd(i, "length", v)} disabled={ro} /></td>,
                ])}
              </tr>
              <tr>
                <td className={labelCls}>No. of Bundles &amp; Bars</td>
                {data.production.flatMap((c, i) => [
                  <td key={`bu${i}`} className={cellCls}><CellInput value={c.bundles} onChange={(v) => setProd(i, "bundles", v)} disabled={ro} mono /></td>,
                  <td key={`ba${i}`} className={cellCls}><CellInput value={c.bars} onChange={(v) => setProd(i, "bars", v)} disabled={ro} mono /></td>,
                ])}
              </tr>
              <tr>
                <td className={labelCls}>Loose Bars</td>
                {data.production.map((c, i) => (
                  <td key={i} colSpan={2} className={cellCls}><CellInput value={c.looseBars} onChange={(v) => setProd(i, "looseBars", v)} disabled={ro} mono /></td>
                ))}
              </tr>
              <tr>
                <td className={labelCls}>RM Consumption (No. of Coils)</td>
                {data.production.map((c, i) => (
                  <td key={i} colSpan={2} className={cellCls}><CellInput value={c.coils} onChange={(v) => setProd(i, "coils", v)} disabled={ro} mono /></td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        {!ro && sizeCount < MAX_SIZES && (
          <button type="button" onClick={addSize} className="mt-2 w-full rounded-md border border-dashed border-slate-400 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 sm:w-auto sm:py-1.5 sm:text-xs">
            + Add size
          </button>
        )}

        {/* damage details — one column per size */}
        <div className="mt-3 overflow-x-auto">
          <table className={tableCls} style={wide ? { minWidth: 110 + sizeCount * 110 } : undefined}>
            <colgroup>
              <col style={{ width: `${labelPct}%` }} />
              {data.damage.map((_, i) => <col key={i} />)}
            </colgroup>
            <thead>
              <tr><th colSpan={1 + sizeCount} className={titleCls}>DAMAGE DETAILS</th></tr>
            </thead>
            <tbody>
              {([
                ["Welded Bars", "weldedBars"],
                ["Scrap Bars", "scrapBars"],
                ["Print Issue / Zn Issue", "printZnIssue"],
                ["Black Patch / White Patch", "blackWhitePatch"],
              ] as [string, keyof DamageColumn][]).map(([label, key]) => (
                <tr key={key}>
                  <td className={labelCls}>{label}</td>
                  {data.damage.map((c, i) => (
                    <td key={i} className={cellCls}><CellInput value={c[key]} onChange={(v) => setDamage(i, key, v)} disabled={ro} mono /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* delays — table on PC / print, cards on mobile */}
        <table className={`${tableCls} mt-3 hidden md:table print:table`}>
          <colgroup>
            <col className="w-[11%]" /><col className="w-[11%]" /><col className="w-[12%]" />
            <col className="w-[19%]" /><col className="w-[47%]" />
          </colgroup>
          <thead>
            <tr><th colSpan={5} className={titleCls}>DELAYS</th></tr>
            <tr>
              <th colSpan={2} className={headCls}>Time</th>
              <th rowSpan={2} className={headCls}>Duration (Min)</th>
              <th rowSpan={2} className={headCls}>Department</th>
              <th rowSpan={2} className={headCls}>Explanation</th>
            </tr>
            <tr>
              <th className={headCls}>From</th>
              <th className={headCls}>To</th>
            </tr>
          </thead>
          <tbody>
            {data.delays.map((r) => (
              <tr key={r.id}>
                <td className={cellCls}>{timeInput(r, "from")}</td>
                <td className={cellCls}>{timeInput(r, "to")}</td>
                <td className={`${cellCls} text-center`}>{durationCell(r)}</td>
                <td className={cellCls}>{departmentSelect(r)}</td>
                <td className={cellCls}>
                  <div className="flex items-center gap-1">
                    {explanationField(r)}
                    {removeButton(r)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-3 md:hidden print:hidden">
          <div className={`${titleCls} border-b-0`}>DELAYS</div>
          <div className="divide-y divide-slate-300 border border-slate-800">
            {data.delays.map((r, i) => (
              <div key={r.id} className="space-y-2 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Delay {i + 1}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-right">{durationCell(r)}</span>
                    {removeButton(r)}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-xs text-slate-500">From</span>
                    <div className="rounded border border-slate-300">{timeInput(r, "from")}</div>
                  </label>
                  <label className="block">
                    <span className="text-xs text-slate-500">To</span>
                    <div className="rounded border border-slate-300">{timeInput(r, "to")}</div>
                  </label>
                </div>
                <label className="block">
                  <span className="text-xs text-slate-500">Department</span>
                  <div className="rounded border border-slate-300">{departmentSelect(r)}</div>
                </label>
                <div>
                  <span className="text-xs text-slate-500">Explanation</span>
                  <div className="flex items-center gap-1 rounded border border-slate-300">{explanationField(r)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-start sm:justify-between">
          {!ro ? (
            <button type="button" onClick={() => setData((d) => ({ ...d, delays: [...d.delays, newDelayRow()] }))} className="no-print rounded-md border border-dashed border-slate-400 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 sm:py-1.5 sm:text-xs">
              + Add delay row
            </button>
          ) : <span className="hidden sm:block" />}
          <div className="border border-slate-800 px-4 py-2 text-center text-[15px] font-bold">
            TOTAL DOWNTIME:{" "}
            <span className="font-mono text-blue-900 underline decoration-dotted underline-offset-4">{formatTotalDowntime(totalDowntime)}</span>
          </div>
        </div>

        {/* saw cutter + remarks */}
        <div className="mt-6 grid grid-cols-1 border border-slate-800 sm:mt-8 md:grid-cols-2">
          <div className="border-b border-slate-800 p-3 md:border-b-0 md:border-r">
            <h3 className="mb-2 border-b border-slate-800 pb-1 text-center font-bold">SAW CUTTER DETAILS</h3>
            <div className="space-y-2">
              <Row label="Blade Type" narrow>
                <OptionPicker options={BLADE_TYPES} value={data.saw.bladeType} onChange={(v) => setSaw("bladeType", v)} disabled={ro} />
              </Row>
              <Row label="Saw Line" narrow>
                <OptionPicker options={SAW_LINES} value={data.saw.sawLine} onChange={(v) => setSaw("sawLine", v)} disabled={ro} />
              </Row>
              <Row label="Serial Number" narrow>
                <TextField value={data.saw.serialNumber} onChange={(v) => setSaw("serialNumber", v)} disabled={ro} mono />
              </Row>
              <Row label="Total No of Cuts" narrow>
                <TextField value={data.saw.totalCuts} onChange={(v) => setSaw("totalCuts", v)} disabled={ro} mono />
              </Row>
              <Row label="Total Weight (MT)" narrow>
                <TextField value={data.saw.totalWeightMt} onChange={(v) => setSaw("totalWeightMt", v)} disabled={ro} mono />
              </Row>
            </div>
          </div>
          <div className="flex flex-col p-3">
            <h3 className="mb-2 border-b border-slate-800 pb-1 text-center font-bold">REMARKS / SUGGESTIONS</h3>
            <textarea
              value={data.remarks}
              disabled={ro}
              onChange={(e) => set("remarks", e.target.value)}
              rows={6}
              className="w-full flex-1 resize-none rounded border border-dashed border-slate-300 p-2 outline-none focus:border-slate-500 disabled:bg-white"
            />
          </div>
        </div>

        {/* sign-off */}
        <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 border-t border-slate-800 pt-3 md:grid-cols-2">
          <div>
            <div><b>Prepared By:</b> <i className="text-slate-600">Shift In Charge</i></div>
            <div className="mt-1 flex items-center gap-3">
              <span className="w-16 shrink-0">Name</span>
              <OptionPicker options={SHIFT_IN_CHARGE} value={data.preparedByName} onChange={(v) => set("preparedByName", v)} disabled={ro} />
            </div>
            <div className="mt-2 font-mono text-[10px] text-slate-500">Issue No: 01 &nbsp; Reviewed by: MD</div>
          </div>
          <div>
            <div><b>Checked By:</b> <i className="text-slate-600">Production Engineer</i></div>
            <div className="mt-1 flex items-center gap-3">
              <span className="w-16">Name</span>
              <TextField value={data.checkedByName} onChange={(v) => set("checkedByName", v)} disabled={ro} />
            </div>
            <div className="mt-2 font-mono text-[10px] text-slate-500">Date of Issue: 2016.10.06 &nbsp; Approved by: GM</div>
          </div>
        </div>
        <div className="mt-4 border-t border-slate-100 pt-2 text-center font-mono text-[10px] text-slate-400">
          Report ID: {record ? `#${record.report_no}` : "(new)"} · Submitter: {record?.created_by_name ?? submitter} · Master Production Report R06
        </div>
      </div>

      <ProductionOrderPrint
        data={data}
        totalDowntime={totalDowntime}
        reportNo={record?.report_no ?? null}
        submitter={record?.created_by_name ?? submitter}
      />
    </div>
  );
}

// ------------------------------------------------------------------ styling + small components
const tableCls = "w-full table-fixed border-collapse border border-slate-800";
const titleCls = "border border-slate-800 bg-slate-50 py-1.5 text-center font-bold";
const headCls = "border border-slate-800 py-1 text-center font-medium";
const labelCls = "border border-slate-800 px-1.5 py-1.5 text-xs font-medium leading-tight sm:px-2 sm:text-[13px]";
const cellCls = "border border-slate-800 p-0.5";
const fieldCls =
  "w-full min-w-0 border-b border-dashed border-slate-300 bg-slate-50 px-2 py-1 outline-none focus:border-slate-700 focus:bg-white disabled:text-slate-900";
const timeCls = "w-full min-w-0 bg-transparent px-1 py-1.5 text-center font-mono font-bold outline-none focus:bg-slate-50";
const selectCls = "w-full min-w-0 bg-transparent px-1 py-1.5 outline-none focus:bg-slate-50 disabled:text-slate-900 disabled:opacity-100";

function Row({ label, children, narrow }: { label: string; children: React.ReactNode; narrow?: boolean }) {
  return (
    <div className={`grid items-center gap-2 ${narrow ? "grid-cols-[105px_minmax(0,1fr)] sm:grid-cols-[120px_minmax(0,1fr)]" : "grid-cols-[105px_minmax(0,1fr)] sm:grid-cols-[130px_minmax(0,1fr)]"}`}>
      <span className="font-medium">{label}</span>
      <div>{children}</div>
    </div>
  );
}

function TextField({ value, onChange, disabled, mono, placeholder }: {
  value: string; onChange: (v: string) => void; disabled?: boolean; mono?: boolean; placeholder?: string;
}) {
  return (
    <input
      value={value}
      disabled={disabled}
      placeholder={disabled ? "" : placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={`${fieldCls} ${mono ? "font-mono" : ""}`}
    />
  );
}

function CellInput({ value, onChange, disabled, mono, bold, placeholder }: {
  value: string; onChange: (v: string) => void; disabled?: boolean; mono?: boolean; bold?: boolean; placeholder?: string;
}) {
  return (
    <input
      value={value}
      disabled={disabled}
      placeholder={disabled ? "" : placeholder}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full min-w-0 bg-transparent px-1 py-1 text-center outline-none focus:bg-slate-50 disabled:text-slate-900 ${mono ? "font-mono" : ""} ${bold ? "font-bold" : ""}`}
    />
  );
}

/** Number box with a fixed unit after it: typing "2" shows "2 MM". Only digits and "." are kept. */
function UnitInput({ value, unit, onChange, disabled }: {
  value: string; unit: string; onChange: (v: string) => void; disabled?: boolean;
}) {
  return (
    <label className="flex cursor-text items-center justify-center px-1 py-1 font-mono focus-within:bg-slate-50">
      <input
        value={value}
        disabled={disabled}
        inputMode="decimal"
        onChange={(e) => onChange(numberOnly(e.target.value))}
        style={{ width: `${Math.max(value.length, 1) + 0.5}ch` }}
        className="min-w-0 bg-transparent text-right outline-none disabled:text-slate-900"
      />
      <span className={`ml-0.5 shrink-0 ${value ? "text-slate-900" : "text-slate-300"}`}>{unit}</span>
    </label>
  );
}

/** "T1 / T2 / T3 …" — clicking an option underlines it (single choice). */
function OptionPicker({ options, value, onChange, disabled, mono }: {
  options: readonly string[]; value: string; onChange: (v: string) => void; disabled?: boolean; mono?: boolean;
}) {
  return (
    <div className={`flex flex-wrap items-center gap-x-0.5 gap-y-1 sm:gap-x-1.5 ${mono ? "font-mono" : ""}`}>
      {options.map((o, i) => {
        const selected = o === value;
        return (
          <span key={o} className="flex items-center gap-0.5 sm:gap-1.5">
            {i > 0 && <span className="text-slate-300">/</span>}
            <button
              type="button"
              disabled={disabled}
              onClick={() => onChange(selected ? "" : o)}
              aria-pressed={selected}
              className={`rounded px-1.5 py-1 sm:px-0.5 sm:py-0 ${
                selected
                  ? "font-bold text-slate-900 underline decoration-2 underline-offset-4"
                  : "text-slate-400 enabled:hover:text-slate-700"
              } disabled:cursor-default`}
            >
              {o}
            </button>
          </span>
        );
      })}
    </div>
  );
}
