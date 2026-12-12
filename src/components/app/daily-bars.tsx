"use client";

import { useState } from "react";

export type DayPoint = { day: string; label: string; value: number };

/** Barras diarias de una sola serie, con aviso al pasar el ratón y tabla accesible. */
export function DailyBars({ title, data, unit }: { title: string; data: DayPoint[]; unit: [string, string] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((s, d) => s + d.value, 0);
  const ticks = [max, Math.round(max / 2), 0].filter((v, i, a) => a.indexOf(v) === i);
  const h = hover === null ? null : data[hover];
  return (
    <figure className="space-y-2">
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{title}</span>
        <span className="shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {h ? `${h.label}: ${h.value} ${h.value === 1 ? unit[0] : unit[1]}` : `${total} en 30 días`}
        </span>
      </figcaption>
      <div className="flex gap-2">
        <div className="flex h-32 flex-col justify-between text-right text-[10px] text-muted-foreground tabular-nums">
          {ticks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="relative h-32 flex-1">
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            {ticks.map((t) => (
              <div key={t} className="border-t border-border/60" />
            ))}
          </div>
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)} role="img" aria-label={`${title}: ${total} en 30 días`}>
            {data.map((d, i) => (
              <div key={d.day} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
                <div
                  className={`w-full rounded-t-[4px] transition-opacity ${hover !== null && hover !== i ? "opacity-40" : ""}`}
                  style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value ? 2 : 0, background: "var(--chart-1)" }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-between pl-6 text-[10px] text-muted-foreground">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">Ver como tabla</summary>
        <table className="mt-1 w-full tabular-nums">
          <tbody>
            {data.map((d) => (
              <tr key={d.day}>
                <td>{d.label}</td>
                <td className="text-right">{d.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
