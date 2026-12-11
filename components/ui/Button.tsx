import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

/** Buttons from design-system/bloom-21/MASTER.md. Colours are tokens only, contrast-tested in scripts/test-contrast.ts. */
export type ButtonVariant = "primary" | "tinted" | "soft" | "accent" | "plain" | "danger" | "ghost" | "onAlert";
const VARIANT: Record<ButtonVariant, string> = {
  primary: "btn-grad", // a warm sage pill (MASTER.md v3)
  tinted: "bg-sky-tint text-tint",
  soft: "bg-sage-tint text-sage-ink",
  accent: "bg-sun text-on-sun",
  plain: "bg-transparent text-tint",
  danger: "bg-alert text-on-alert",
  ghost: "bg-grouped text-ink",
  onAlert: "bg-surface text-alert-ink", // a white button on the coral emergency card (7.2:1)
};
const SIZE = { sm: "min-h-9 px-3.5 text-subhead rounded-full", md: "min-h-11 px-4.5 rounded-full", lg: "min-h-13 px-6 text-[1.05rem] rounded-full" };

type Common = { variant?: ButtonVariant; size?: keyof typeof SIZE; full?: boolean; icon?: ReactNode; className?: string; children?: ReactNode };

export function buttonClass({ variant = "primary", size = "md", full, className }: Omit<Common, "icon" | "children">) {
  return cx(
    "press inline-flex select-none items-center justify-center gap-2 font-bold disabled:opacity-40",
    VARIANT[variant], SIZE[size], full && "w-full", className,
  );
}

export function Button({ variant, size, full, icon, className, children, ...rest }: Common & Omit<ComponentProps<"button">, "className" | "children">) {
  return (
    <button {...rest} className={buttonClass({ variant, size, full, className })}>
      {icon}{children}
    </button>
  );
}

/** A link that looks like a button. External, tel:, blob: (a recorded video) and /api/ downloads use a plain <a>. */
export function ButtonLink({ href, variant, size, full, icon, className, children, ...rest }: Common & { href: string } & Omit<ComponentProps<"a">, "className" | "children" | "href">) {
  const cls = buttonClass({ variant, size, full, className });
  if (/^(https?:|tel:|mailto:|blob:|data:|\/api\/)/.test(href) || rest.download !== undefined) return <a href={href} className={cls} {...rest}>{icon}{children}</a>;
  return <Link href={href} className={cls} {...rest}>{icon}{children}</Link>;
}
