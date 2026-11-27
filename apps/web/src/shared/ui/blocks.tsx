import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/shared/lib";

/** Cabeçalho de página: rótulo em mono, título, subtítulo e ações à direita. */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-6", className)}>
      <div className="flex flex-col gap-1.5">
        {eyebrow && <p className="font-mono text-xs font-semibold tracking-[0.14em] text-muted uppercase">{eyebrow}</p>}
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export type Tone = "success" | "warning" | "error" | "neutral" | "action";
const pillTones: Record<Tone, string> = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  error: "bg-error-soft text-error",
  neutral: "bg-sunken text-muted",
  action: "bg-action-soft text-action",
};

/** Situação com ponto colorido (Pago, Pendente, Publicado…). */
export function StatusPill({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap", pillTones[tone], className)}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/** Tabela dentro de um cartão, com cabeçalho em mono. */
export function DataTable({ className, children, ...props }: ComponentProps<"table">) {
  return (
    <div className={cn("overflow-x-auto rounded-lg border border-border bg-surface px-5 py-2 shadow-1", className)}>
      <table className="w-full min-w-[640px] border-collapse text-left text-[15px]" {...props}>
        {children}
      </table>
    </div>
  );
}
export function Th({ className, align, ...props }: ComponentProps<"th"> & { align?: "right" }) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-border px-3 py-3 font-mono text-[11px] font-semibold tracking-[0.1em] text-muted uppercase",
        align === "right" && "text-right",
        className,
      )}
      {...props}
    />
  );
}
export function Td({ className, align, ...props }: ComponentProps<"td"> & { align?: "right" }) {
  return <td className={cn("border-b border-border px-3 py-3.5 align-middle [tr:last-child_&]:border-b-0", align === "right" && "text-right", className)} {...props} />;
}

/** Abas de navegação (links), como em Todos / Publicados / Rascunhos. */
export function Tabs({ items, active, className }: { items: { href: string; label: string }[]; active: string; className?: string }) {
  return (
    <nav className={cn("border-b border-border", className)}>
      <ul className="flex gap-6">
        {items.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.href === active ? "page" : undefined}
              className={cn(
                "-mb-px inline-block border-b-2 pb-3 text-[15px] no-underline",
                t.href === active ? "border-action font-semibold text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Pílula de filtro; ativa fica preenchida em petróleo. */
export function Chip({ active, className, ...props }: ComponentProps<"button"> & { active?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
        active ? "border-action bg-action text-on-action" : "border-border-strong bg-surface text-muted hover:text-fg",
        className,
      )}
      {...props}
    />
  );
}
export function ChipLink({ active, className, ...props }: ComponentProps<typeof Link> & { active?: boolean }) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-full border px-4 py-2 text-sm font-semibold no-underline transition-colors",
        active ? "border-action bg-action text-on-action" : "border-border-strong bg-surface text-muted hover:text-fg",
        className,
      )}
      {...props}
    />
  );
}

/** Indicador numérico com variação (Receita, Vendas…). */
export function StatCard({ label, value, delta, down }: { label: string; value: ReactNode; delta?: string; down?: boolean }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-5 shadow-1">
      <p className="text-sm text-muted">{label}</p>
      <p className="font-display text-3xl font-bold tabular-nums">{value}</p>
      {delta && (
        <p className={cn("text-xs font-semibold", down ? "text-error" : "text-success")}>
          <span aria-hidden="true">{down ? "▼" : "▲"}</span> <span className="sr-only">{down ? "queda de" : "alta de"}</span>
          {delta}
        </p>
      )}
    </div>
  );
}

export function ProgressBar({ value, tone = "action", className, label }: { value: number; tone?: "action" | "error"; className?: string; label?: string }) {
  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-sunken", className)}
    >
      <div className={cn("h-full rounded-full", tone === "error" ? "bg-error" : "bg-action")} style={{ width: `${value}%` }} />
    </div>
  );
}

/** Linha de gabarito: pontos feitos, o atual vazado e os próximos vazios. */
export function FlowLine({ total, done, className, label }: { total: number; done: number; className?: string; label?: string }) {
  return (
    <ol aria-label={label ?? `${done} de ${total} concluídos`} className={cn("flex items-center", className)}>
      {Array.from({ length: total }, (_, i) => {
        const state = i < done ? "done" : i === done ? "current" : "todo";
        return (
          <li key={i} className="flex flex-1 items-center last:flex-none">
            <span
              className={cn(
                "size-4 shrink-0 rounded-full border-2",
                state === "done" && "border-line-done bg-line-done",
                state === "current" && "size-[18px] border-[3px] border-line-done bg-surface",
                state === "todo" && "border-line bg-surface",
              )}
            />
            {i < total - 1 && <span className={cn("h-0.5 flex-1", i < done ? "bg-line-done" : "bg-line")} />}
          </li>
        );
      })}
    </ol>
  );
}

/** Etapas horizontais (checkout e assistente de curso). */
export function Stepper({ steps, current, className }: { steps: string[]; current: number; className?: string }) {
  return (
    <ol className={cn("flex items-center gap-3 text-sm", className)}>
      {steps.map((s, i) => (
        <li key={s} className={cn("flex items-center gap-3", i < steps.length - 1 && "flex-1")} aria-current={i === current ? "step" : undefined}>
          <span
            aria-hidden="true"
            className={cn(
              "size-4 shrink-0 rounded-full border-2",
              i < current && "border-line-done bg-line-done",
              i === current && "border-[3px] border-line-done bg-surface",
              i > current && "border-line bg-surface",
            )}
          />
          <span className={cn("whitespace-nowrap", i === current ? "font-semibold text-fg" : i < current ? "text-fg" : "text-muted")}>{s}</span>
          {i < steps.length - 1 && <span aria-hidden="true" className={cn("h-0.5 flex-1", i < current ? "bg-line-done" : "bg-line")} />}
        </li>
      ))}
    </ol>
  );
}

/** Linha do tempo vertical (pedido, solicitação de instrutor). */
export function Timeline({ items }: { items: { title: string; meta: string; state: "done" | "current" | "todo" | "error" }[] }) {
  return (
    <ol className="flex flex-col">
      {items.map((it, i) => (
        <li key={it.title} className="relative flex gap-4 pb-5 last:pb-0">
          {i < items.length - 1 && (
            <span aria-hidden="true" className={cn("absolute top-4 left-[7px] h-full w-0.5", it.state === "done" ? "bg-line-done" : "bg-line")} />
          )}
          <span
            aria-hidden="true"
            className={cn(
              "relative mt-1 size-4 shrink-0 rounded-full border-2",
              it.state === "done" && "border-line-done bg-line-done",
              it.state === "current" && "border-[3px] border-line-done bg-surface",
              it.state === "todo" && "border-line bg-surface",
              it.state === "error" && "border-error bg-error",
            )}
          />
          <div>
            <p className={cn("font-semibold", it.state === "todo" && "text-muted")}>{it.title}</p>
            <p className="font-mono text-xs text-muted">{it.meta}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Pares rótulo/valor (resumo do pedido, detalhes do reembolso). */
export function KeyValues({ rows, className }: { rows: [ReactNode, ReactNode][]; className?: string }) {
  return (
    <dl className={cn("flex flex-col gap-2 text-[15px]", className)}>
      {rows.map(([k, v], i) => (
        <div key={i} className="flex items-baseline justify-between gap-4">
          <dt className="text-muted">{k}</dt>
          <dd className="text-right font-semibold">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function IconTile({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("grid size-11 place-items-center rounded-md bg-action-soft text-action", className)}>{children}</span>;
}

export function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span className={cn("grid size-9 place-items-center rounded-full bg-action-soft font-mono text-xs font-bold text-action", className)}>{initials}</span>
  );
}

/** Ícone redondo de resultado (check verde) usado nas telas de confirmação. */
export function ResultIcon({ tone = "success", children }: { tone?: "success" | "error" | "action"; children: ReactNode }) {
  return (
    <span
      className={cn(
        "mx-auto grid size-20 place-items-center rounded-full",
        tone === "success" && "bg-success-soft text-success",
        tone === "error" && "bg-error-soft text-error",
        tone === "action" && "bg-action-soft text-action",
      )}
    >
      {children}
    </span>
  );
}
