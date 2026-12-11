"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { formatDate, formatDuration, formatTotalDowntime, format12h, minutesBetween } from "@/lib/time";
import {
  BLADE_TYPES, MACHINE_LINES, PRODUCTS, SAW_LINES, SHIFTS, SHIFT_IN_CHARGE,
  withUnit, type DamageColumn, type ProductionOrderData,
} from "@/lib/types";

/**
 * Print-only copy of the report, laid out for one A4 page.
 *
 * It uses a fixed width (A4 minus margins) and no responsive classes, so it prints
 * the same from a phone or a PC. On screen it sits off-canvas so it can be measured;
 * if the content is taller than the page (many delay rows, long remarks) it is
 * scaled down to fit on a single sheet.
 */
const PX_PER_MM = 96 / 25.4;
const PAGE_W_MM = 194; // 210mm − 2 × 8mm margins (see @page in globals.css)
const PAGE_H_MM = 279; // 297mm − 2 × 8mm margins, minus a little safety

interface Props {
  data: ProductionOrderData;
  totalDowntime: number;
  reportNo: number | null;
  submitter: string;
}

export function ProductionOrderPrint({ data, totalDowntime, reportNo, submitter }: Props) {
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const measure = () => {
      const h = el.offsetHeight; // layout height, unaffected by the transform below
      const scale = Math.min(1, (PAGE_H_MM * PX_PER_MM) / h);
      setFit((f) => (f.scale === scale && f.height === h ? f : { scale, height: h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = data.production.length;
  const labelPct = n <= 2 ? 29 : Math.max(16, 29 - (n - 2) * 4);
  const delays = data.delays.filter((r) => r.from || r.to || r.department || r.explanation);
  const blankDelayRows = Math.max(0, 4 - delays.length);

  return (
    <div aria-hidden className="pointer-events-none fixed top-0 left-[-10000px] print:static print:left-auto">
      <div className="overflow-hidden" style={{ width: `${PAGE_W_MM}mm`, height: fit.height ? fit.height * fit.scale : undefined }}>
        <div
          ref={inner}
          className="bg-white text-[10.5px] leading-snug text-black"
          style={{ width: `${PAGE_W_MM}mm`, transform: `scale(${fit.scale})`, transformOrigin: "top center" }}
        >
          <h1 className="pb-2 text-center text-[18px] font-bold tracking-wide">MASTER PRODUCTION REPORT R06</h1>

          {/* header */}
          <div className="grid grid-cols-2 gap-x-5 border-y border-black py-2">
            <div className="space-y-1">
              <Field label="Date" mono>{formatDate(data.date)}</Field>
              <Field label="Production Line" plain><Options options={MACHINE_LINES} value={data.productionLine} mono /></Field>
              <Field label="Operator">{data.operator}</Field>
              <Field label="Operational Time" mono>{data.operationalTime}</Field>
              <Field label="Size">{data.size}</Field>
            </div>
            <div className="space-y-1">
              <Field label="Shift" plain><Options options={SHIFTS} value={data.shift} /></Field>
              <Field label="Avg. Mill Speed" mono>{data.avgMillSpeed}</Field>
              <Field label="Shift Duration" mono>{data.shiftDuration}</Field>
              <Field label="Product" plain><Options options={PRODUCTS} value={data.product} /></Field>
            </div>
          </div>

          {/* production details */}
          <table className={`${table} mt-2`}>
            <colgroup>
              <col style={{ width: `${labelPct}%` }} />
              {data.production.flatMap((_, i) => [<col key={`a${i}`} />, <col key={`b${i}`} />])}
            </colgroup>
            <tbody>
              <tr><td colSpan={1 + 2 * n} className={title}>PRODUCTION DETAILS</td></tr>
              <tr>
                <td className={label}>Parameters</td>
                {data.production.map((c, i) => <td key={i} colSpan={2} className={`${cell} font-bold`}>{c.sizeHeader}</td>)}
              </tr>
              <tr>
                <td className={label}>Thickness &amp; Length</td>
                {data.production.flatMap((c, i) => [
                  <td key={`t${i}`} className={`${cell} font-mono`}>{withUnit(c.thickness, "MM")}</td>,
                  <td key={`l${i}`} className={`${cell} font-mono`}>{withUnit(c.length, "M")}</td>,
                ])}
              </tr>
              <tr>
                <td className={label}>No. of Bundles &amp; Bars</td>
                {data.production.flatMap((c, i) => [
                  <td key={`bu${i}`} className={`${cell} font-mono`}>{c.bundles}</td>,
                  <td key={`ba${i}`} className={`${cell} font-mono`}>{c.bars}</td>,
                ])}
              </tr>
              <tr>
                <td className={label}>Loose Bars</td>
                {data.production.map((c, i) => <td key={i} colSpan={2} className={`${cell} font-mono`}>{c.looseBars}</td>)}
              </tr>
              <tr>
                <td className={label}>RM Consumption (No. of Coils)</td>
                {data.production.map((c, i) => <td key={i} colSpan={2} className={`${cell} font-mono`}>{c.coils}</td>)}
              </tr>
            </tbody>
          </table>

          {/* damage details */}
          <table className={`${table} mt-2`}>
            <colgroup>
              <col style={{ width: `${labelPct}%` }} />
              {data.damage.map((_, i) => <col key={i} />)}
            </colgroup>
            <tbody>
              <tr><td colSpan={1 + n} className={title}>DAMAGE DETAILS</td></tr>
              {DAMAGE_ROWS.map(([text, key]) => (
                <tr key={key}>
                  <td className={label}>{text}</td>
                  {data.damage.map((c, i) => <td key={i} className={`${cell} font-mono`}>{c[key]}</td>)}
                </tr>
              ))}
            </tbody>
          </table>

          {/* delays */}
          <table className={`${table} mt-2`}>
            <colgroup>
              <col style={{ width: "11%" }} /><col style={{ width: "11%" }} /><col style={{ width: "12%" }} />
              <col style={{ width: "20%" }} /><col />
            </colgroup>
            <tbody>
              <tr><td colSpan={5} className={title}>DELAYS</td></tr>
              <tr>
                <td colSpan={2} className={head}>Time</td>
                <td rowSpan={2} className={head}>Duration (Min)</td>
                <td rowSpan={2} className={head}>Department</td>
                <td rowSpan={2} className={head}>Explanation</td>
              </tr>
              <tr>
                <td className={head}>From</td>
                <td className={head}>To</td>
              </tr>
              {delays.map((r) => {
                const mins = minutesBetween(r.from, r.to);
                return (
                  <tr key={r.id}>
                    <td className={`${cell} font-mono font-bold`}>{format12h(r.from)}</td>
                    <td className={`${cell} font-mono font-bold`}>{format12h(r.to)}</td>
                    <td className={cell}>
                      {mins > 0 && (
                        <>
                          <div className="font-mono font-bold">{formatDuration(mins)}</div>
                          <div className="font-mono text-[8.5px] leading-none text-slate-600">({mins} min)</div>
                        </>
                      )}
                    </td>
                    <td className={`${cell} text-left`}>{r.department}</td>
                    <td className={`${cell} text-left`}>{r.explanation}</td>
                  </tr>
                );
              })}
              {Array.from({ length: blankDelayRows }, (_, i) => (
                <tr key={`blank${i}`}>
                  {Array.from({ length: 5 }, (_, j) => <td key={j} className={cell}>&nbsp;</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-1.5 flex justify-end">
            <div className="border border-black px-3 py-1 text-[12px] font-bold">
              TOTAL DOWNTIME: <span className="font-mono underline underline-offset-2">{formatTotalDowntime(totalDowntime)}</span>
            </div>
          </div>

          {/* saw cutter + remarks */}
          <div className="mt-3 grid grid-cols-2 border border-black">
            <div className="border-r border-black p-2">
              <div className="mb-1 border-b border-black pb-0.5 text-center font-bold">SAW CUTTER DETAILS</div>
              <div className="space-y-1">
                <Field label="Blade Type" narrow plain><Options options={BLADE_TYPES} value={data.saw.bladeType} /></Field>
                <Field label="Saw Line" narrow plain><Options options={SAW_LINES} value={data.saw.sawLine} /></Field>
                <Field label="Serial Number" narrow mono>{data.saw.serialNumber}</Field>
                <Field label="Total No of Cuts" narrow mono>{data.saw.totalCuts}</Field>
                <Field label="Total Weight (MT)" narrow mono>{data.saw.totalWeightMt}</Field>
              </div>
            </div>
            <div className="flex flex-col p-2">
              <div className="mb-1 border-b border-black pb-0.5 text-center font-bold">REMARKS / SUGGESTIONS</div>
              <div className="min-h-[22mm] flex-1 whitespace-pre-wrap rounded-sm border border-dashed border-slate-400 p-1.5">{data.remarks}</div>
            </div>
          </div>

          {/* sign-off */}
          <div className="mt-3 grid grid-cols-2 gap-x-5 border-t border-black pt-2">
            <div>
              <div><b>Prepared By:</b> <i>Shift In Charge</i></div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="w-10 shrink-0">Name</span>
                <Options options={SHIFT_IN_CHARGE} value={data.preparedByName} extra />
              </div>
              <div className="mt-1.5 font-mono text-[8.5px] text-slate-600">Issue No: 01 &nbsp; Reviewed by: MD</div>
            </div>
            <div>
              <div><b>Checked By:</b> <i>Production Engineer</i></div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="w-10 shrink-0">Name</span>
                <span className="min-h-[14px] flex-1 border-b border-dashed border-slate-400 px-1">{data.checkedByName}</span>
              </div>
              <div className="mt-1.5 font-mono text-[8.5px] text-slate-600">Date of Issue: 2016.10.06 &nbsp; Approved by: GM</div>
            </div>
          </div>
          <div className="mt-2 border-t border-slate-200 pt-1 text-center font-mono text-[8px] text-slate-500">
            Report ID: {reportNo ? `#${reportNo}` : "(new)"} · Submitter: {submitter} · Master Production Report R06
          </div>
        </div>
      </div>
    </div>
  );
}

const DAMAGE_ROWS: [string, keyof DamageColumn][] = [
  ["Welded Bars", "weldedBars"],
  ["Scrap Bars", "scrapBars"],
  ["Print Issue / Zn Issue", "printZnIssue"],
  ["Black Patch / White Patch", "blackWhitePatch"],
];

const table = "w-full table-fixed border-collapse border border-black";
const title = "border border-black bg-slate-100 py-0.5 text-center font-bold";
const head = "border border-black py-0.5 text-center font-medium";
const label = "border border-black px-1.5 py-1 font-medium";
const cell = "border border-black px-1 py-1 text-center";

function Field({ label, children, mono, narrow, plain }: { label: string; children: React.ReactNode; mono?: boolean; narrow?: boolean; plain?: boolean }) {
  return (
    <div className={`grid items-baseline gap-2 ${narrow ? "grid-cols-[26mm_1fr]" : "grid-cols-[28mm_1fr]"}`}>
      <span className="font-medium">{label}</span>
      <span className={`min-h-[14px] px-1 ${plain ? "" : "border-b border-dashed border-slate-400"} ${mono ? "font-mono" : ""}`}>{children}</span>
    </div>
  );
}

/** "T1 / T2 / …" with the chosen one bold + underlined, like the paper form. */
function Options({ options, value, mono, extra }: { options: readonly string[]; value: string; mono?: boolean; extra?: boolean }) {
  const list = extra && value && !options.includes(value) ? [...options, value] : options;
  return (
    <span className={mono ? "font-mono" : ""}>
      {list.map((o, i) => (
        <span key={o}>
          {i > 0 && <span className="text-slate-400"> / </span>}
          <span className={o === value ? "font-bold underline decoration-[1.5px] underline-offset-2" : "text-slate-500"}>{o}</span>
        </span>
      ))}
    </span>
  );
}
