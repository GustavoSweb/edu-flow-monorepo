import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/shared/lib";
import { inputClass } from "./input-class";

type Labelled = { label: ReactNode; hint?: ReactNode; error?: string; wrapperClassName?: string };

function Wrapper({ label, hint, error, wrapperClassName, children }: Labelled & { children: ReactNode }) {
  return (
    <label className={cn("flex flex-col gap-1.5", wrapperClassName)}>
      <span className="text-sm font-semibold text-fg">{label}</span>
      {children}
      {error ? (
        <span role="alert" className="text-sm text-error">
          {error}
        </span>
      ) : hint ? (
        <span className="text-xs text-muted">{hint}</span>
      ) : null}
    </label>
  );
}

/** Select nativo com o visual dos campos da marca. */
export function SelectField({ label, hint, error, wrapperClassName, className, children, ...props }: Labelled & ComponentProps<"select">) {
  return (
    <Wrapper label={label} hint={hint} error={error} wrapperClassName={wrapperClassName}>
      <select
        aria-invalid={!!error}
        className={cn(
          inputClass,
          "appearance-none bg-[length:10px] bg-[right_1rem_center] bg-no-repeat pr-10",
          "bg-[url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M0 0h10L5 6z' fill='%235c5850'/%3E%3C/svg%3E\")]",
          error ? "border-error" : "border-border-strong",
          className,
        )}
        {...props}
      >
        {children}
      </select>
    </Wrapper>
  );
}

export function TextareaField({ label, hint, error, wrapperClassName, className, ...props }: Labelled & ComponentProps<"textarea">) {
  return (
    <Wrapper label={label} hint={hint} error={error} wrapperClassName={wrapperClassName}>
      <textarea
        aria-invalid={!!error}
        rows={4}
        className={cn(inputClass, "resize-y leading-relaxed", error ? "border-error" : "border-border-strong", className)}
        {...props}
      />
    </Wrapper>
  );
}

/** Campo de texto simples, sem estado (para formulários de servidor e telas de edição). */
export function TextField({ label, hint, error, wrapperClassName, className, prefix, ...props }: Labelled & ComponentProps<"input"> & { prefix?: string }) {
  return (
    <Wrapper label={label} hint={hint} error={error} wrapperClassName={wrapperClassName}>
      <span className="relative flex">
        {prefix && <span className="pointer-events-none absolute inset-y-0 left-4 my-auto h-fit text-[15px] text-muted">{prefix}</span>}
        <input
          aria-invalid={!!error}
          className={cn(inputClass, error ? "border-error" : "border-border-strong", prefix && "pl-12", className)}
          {...props}
        />
      </span>
    </Wrapper>
  );
}
