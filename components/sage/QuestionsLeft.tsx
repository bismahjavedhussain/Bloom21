"use client";
import { useState } from "react";
import { fmt } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T } from "@/components/i18n/T";

/** Shown when this many of the day's questions remain, or fewer (lib/fairuse.ts). */
const SHOW_FROM = 5;

/** How many questions are left today, near the end only: the limit used to come as a surprise (QA report, 2026-12-23). */
export function useQuestionsLeft() {
  const [left, setLeft] = useState<number | null>(null);
  const note = left != null && left <= SHOW_FROM
    ? <span role="status" data-testid="questions-left"><T s={left === 0 ? S.sage.noneLeft : left === 1 ? S.sage.oneLeft : fmt(S.sage.questionsLeft, { n: left })} /></span>
    : null;
  return { note, setLeft };
}
