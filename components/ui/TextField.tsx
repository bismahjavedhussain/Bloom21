"use client";
import { CircleAlert } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "./cx";

/** Labelled field: a visible label, a filled iOS-style control, a hint, and the error below the field (never only at the top). */
export function Field({ label, hint, error, children, className, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cx("space-y-1.5", className)}>
      <label htmlFor={htmlFor} className="block text-subhead font-semibold">{label}</label>
      {children}
      {error ? (
        <p role="alert" className="flex items-start gap-1.5 text-subhead font-medium text-alert-ink"><CircleAlert size={16} className="mt-0.5" aria-hidden="true" />{error}</p>
      ) : hint ? <p className="text-footnote text-ink-2">{hint}</p> : null}
    </div>
  );
}

export const inputClass = (invalid?: boolean) =>
  cx("w-full min-h-12 rounded-[14px] bg-grouped px-4 py-3 text-ink placeholder:text-ink-2/80 outline-none transition-shadow",
    "focus:bg-surface focus:ring-2 focus:ring-tint", invalid && "ring-2 ring-alert");

/** `className` styles the whole field (label, hint); `inputClassName` the input box alone (e.g. spaced PIN digits). */
export function TextField({ label, hint, error, className, inputClassName, ...rest }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; className?: string; inputClassName?: string } & Omit<ComponentProps<"input">, "className">) {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} className={className} htmlFor={id}>
      <input id={id} aria-invalid={!!error || undefined} {...rest} className={cx(inputClass(!!error), inputClassName)} />
    </Field>
  );
}
