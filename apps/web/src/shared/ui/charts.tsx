import { cn } from "@/shared/lib";

/** Cores de série na ordem fixa da paleta de gráficos da marca. */
const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

type Series = { name: string; values: number[] };

function Legend({ series }: { series: Series[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
      {series.map((s, i) => (
        <li key={s.name} className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-[2px]" style={{ background: SERIES[i] }} />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

function niceMax(v: number) {
  const step = Math.pow(10, Math.floor(Math.log10(v)));
  return Math.ceil(v / step) * step;
}

const W = 640;
const H = 260;
const PAD = { l: 36, r: 8, t: 10, b: 26 };

/** Barras empilhadas por mês (receita por curso/área). */
export function StackedBars({ labels, series, title, className }: { labels: string[]; series: Series[]; title: string; className?: string }) {
  const totals = labels.map((_, i) => series.reduce((acc, s) => acc + (s.values[i] ?? 0), 0));
  const max = niceMax(Math.max(...totals));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const slot = iw / labels.length;
  const bw = slot * 0.56;
  const y = (v: number) => PAD.t + ih - (v / max) * ih;

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} className="w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--chart-grid)" />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">
              {Number.isInteger(t) ? t : t.toFixed(1).replace(".", ",")}
            </text>
          </g>
        ))}
        {labels.map((label, i) => {
          let acc = 0;
          const x = PAD.l + slot * i + (slot - bw) / 2;
          return (
            <g key={label}>
              {series.map((s, si) => {
                const v = s.values[i] ?? 0;
                const top = y(acc + v);
                const h = y(acc) - top;
                acc += v;
                return (
                  <rect key={s.name} x={x} y={top} width={bw} height={Math.max(h - 1.5, 0)} rx={si === series.length - 1 ? 3 : 0} fill={SERIES[si]}>
                    <title>{`${s.name} · ${label}: ${v.toLocaleString("pt-BR")}`}</title>
                  </rect>
                );
              })}
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
                {label}
              </text>
            </g>
          );
        })}
        <line x1={PAD.l} x2={W - PAD.r} y1={y(0)} y2={y(0)} stroke="var(--chart-axis)" />
      </svg>
      <Legend series={series} />
    </figure>
  );
}

/** Linhas (taxa de conclusão em %). */
export function LineChart({ labels, series, title, max = 60, className }: { labels: string[]; series: Series[]; title: string; max?: number; className?: string }) {
  const w = 460;
  const h = 220;
  const pad = { l: 40, r: 10, t: 12, b: 26 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const x = (i: number) => pad.l + (iw / (labels.length - 1)) * i;
  const y = (v: number) => pad.t + ih - (v / max) * ih;
  const ticks = [0, max / 3, (max * 2) / 3, max];

  return (
    <figure className={cn("flex flex-col gap-3", className)}>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={title} className="w-full">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={w - pad.r} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--chart-axis)" : "var(--chart-grid)"} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">
              {Math.round(t)}%
            </text>
          </g>
        ))}
        {labels.map((l, i) => (
          <text key={l} x={x(i)} y={h - 6} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
            {l}
          </text>
        ))}
        {series.map((s, si) => (
          <g key={s.name}>
            <polyline
              points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")}
              fill="none"
              stroke={SERIES[si]}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx={x(s.values.length - 1)} cy={y(s.values.at(-1) ?? 0)} r="3.5" fill={SERIES[si]}>
              <title>{`${s.name}: ${s.values.at(-1)}%`}</title>
            </circle>
          </g>
        ))}
      </svg>
      <Legend series={series} />
    </figure>
  );
}

/** Barras horizontais com rótulo e porcentagem (acertos por disciplina, conclusão por área). */
export function BarList({ items, className }: { items: { label: string; value: number; alert?: boolean }[]; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-3", className)}>
      {items.map((it) => (
        <li key={it.label} className="grid grid-cols-[minmax(120px,170px)_1fr_40px] items-center gap-4 text-[15px]">
          <span>{it.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-sunken">
            <span className={cn("block h-full rounded-full", it.alert ? "bg-error" : "bg-action")} style={{ width: `${it.value}%` }} />
          </span>
          <span className="text-right font-mono text-xs font-semibold tabular-nums">{it.value}%</span>
        </li>
      ))}
    </ul>
  );
}
