/** Minutes between two "HH:mm" times; wraps past midnight (23:50 → 00:10 = 20). */
export function minutesBetween(from: string, to: string): number {
  const f = toMinutes(from);
  const t = toMinutes(to);
  if (f === null || t === null) return 0;
  return t >= f ? t - f : 24 * 60 - f + t;
}

function toMinutes(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(v ?? "");
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 10 → "10MIN", 150 → "02H30M", 60 → "01H00M" (matches the paper report). */
export function formatDuration(min: number): string {
  if (!min) return "";
  if (min < 60) return `${pad(min)}MIN`;
  return `${pad(Math.floor(min / 60))}H${pad(min % 60)}M`;
}

/** 180 → "03 Hours", 190 → "03 Hours 10 Min", 0 → "00 Hours". */
export function formatTotalDowntime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${pad(h)} Hours ${pad(m)} Min` : `${pad(h)} Hours`;
}

/** "2026-10-30" → "30/10/2026" */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, mo, d] = iso.slice(0, 10).split("-");
  return `${d}/${mo}/${y}`;
}

/** "20:00" → "08:00 PM" */
export function format12h(v: string): string {
  const m = toMinutes(v);
  if (m === null) return "";
  const h = Math.floor(m / 60);
  return `${pad(h % 12 || 12)}:${pad(m % 60)} ${h < 12 ? "AM" : "PM"}`;
}
