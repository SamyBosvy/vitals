import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { Band } from "@/lib/health";
import { labels, useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("shrink-0", className)} aria-hidden="true">
      <rect width="64" height="64" rx="14" className="fill-primary" />
      <path d="M9 32h12l5-9 5.5 22L37 13l5 22 3-3h10" fill="none" className="stroke-primary-foreground" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark className="h-7 w-7" />
      Vitals
    </span>
  );
}

const BAND_CLASS: Record<Band, string> = {
  green: "bg-band-green-bg text-band-green-fg border-band-green/40",
  amber: "bg-band-amber-bg text-band-amber-fg border-band-amber/40",
  red: "bg-band-red-bg text-band-red-fg border-band-red/40",
};
const DOT_CLASS: Record<Band, string> = { green: "bg-band-green", amber: "bg-band-amber", red: "bg-band-red" };

/** Score plus the band's name: colour is never the only signal. */
export function HealthBadge({ score, band, size = "sm" }: { score: number; band: Band; size?: "sm" | "lg" }) {
  const t = useT();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium tabular-nums transition-colors duration-500",
        BAND_CLASS[band],
        size === "lg" ? "px-3 py-1 text-base" : "px-2 py-0.5 text-xs",
      )}
    >
      <span className={cn("h-2 w-2 rounded-full", DOT_CLASS[band])} aria-hidden="true" />
      {score} · {labels.band(t, band)}
    </span>
  );
}

export function BandTag({ band }: { band: Band }) {
  const t = useT();
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium", BAND_CLASS[band])}>
      <span className={cn("h-2 w-2 rounded-full", DOT_CLASS[band])} aria-hidden="true" />
      {labels.band(t, band)}
    </span>
  );
}

export function ChurnedTag() {
  const t = useT();
  return (
    <span className="inline-flex rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      {t("Churned", "Perdu")}
    </span>
  );
}

export function Trend({ pct, text }: { pct: number | null; text: string }) {
  const Icon = pct === null || Math.abs(pct) < 1 ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums", pct !== null && pct <= -10 ? "text-band-red-fg" : "text-foreground")}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {text}
    </span>
  );
}

export function Sparkline({ values, className, label }: { values: number[]; className?: string; label?: string }) {
  if (values.length < 2) return <span className="text-xs text-muted-foreground">–</span>;
  const w = 100;
  const h = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  // Colour follows direction: down more than 3% red, up more than 3% green, otherwise neutral.
  const first = values[0] ?? 0;
  const last = values[values.length - 1] ?? 0;
  const change = first ? (last - first) / Math.abs(first) : 0;
  const stroke = change < -0.03 ? "var(--band-red)" : change > 0.03 ? "var(--band-green)" : "var(--muted-foreground)";
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 3 - ((v - min) / span) * (h - 6)).toFixed(1)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-7 w-24", className)} role="img" aria-label={label ?? "trend"} preserveAspectRatio="none">
      <polyline points={pts.join(" ")} fill="none" style={{ stroke }} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between lg:mb-5">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight [@media(max-height:800px)]:text-xl">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground [@media(max-height:800px)]:mt-0.5">{subtitle}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

/** Counts up to a number on first show (0.6 s); static when the user prefers reduced motion. */
export function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef<number | null>(null);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = from.current ?? 0;
    from.current = value;
    if (reduce || start === value || !Number.isInteger(value)) { setShown(value); return; }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 600);
      setShown(Math.round(start + (value - start) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{shown}</>;
}

export function Stat({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg border bg-card p-4 animate-in fade-in duration-300 motion-reduce:animate-none">
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{typeof value === "number" ? <CountUp value={value} /> : value}</div>
      {hint ? <div className="mt-1 text-xs text-muted-foreground">{hint}</div> : null}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{children}</div>;
}

/** Shown next to the health badge while an account has no signals and no TPV yet: its score is only a starting value. */
export function NoDataTag() {
  const t = useT();
  return (
    <span title={t("No signals or TPV yet, so the score is only a starting value. Update signals or import data.", "Pas encore de signaux ni de TPV : le score n'est qu'une valeur de départ. Mettez à jour les signaux ou importez des données.")} className="whitespace-nowrap rounded-full border border-dashed px-2 py-0.5 text-xs text-muted-foreground">
      {t("No data yet", "Pas encore de données")}
    </span>
  );
}
