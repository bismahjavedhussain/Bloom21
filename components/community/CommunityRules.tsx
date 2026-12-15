"use client";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, LoaderCircle, ScrollText } from "lucide-react";
import type { Msg } from "@/lib/i18n";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";

const C = S.community;
const RULES: Msg[] = [C.rule1, C.rule2, C.rule3, C.rule4, C.rule5, C.rule6];

/**
 * The community rules, agreed to once before a first post (Google Play's user-generated content policy; the post
 * routes check it too). Shown in place of the composer until then: a button that opens the rules, and "I agree".
 */
export function CommunityRules({ open, onOpen, onClose, onAgreed }: { open: boolean; onOpen: () => void; onClose: () => void; onAgreed: () => void }) {
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function agree() {
    setBusy(true); setFailed(false);
    try {
      const res = await fetch("/api/community/rules", { method: "POST" });
      if (!res.ok) throw new Error(String(res.status));
      onAgreed();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={onOpen} data-testid="rules-open"
        className="material press flex min-h-14 w-full items-center gap-3 rounded-[26px] border border-line px-4 py-3 text-start font-semibold text-tint shadow-[var(--shadow-card)]">
        <ScrollText size={20} className="shrink-0" aria-hidden="true" />
        <span className="min-w-0 flex-1"><T s={C.rulesToPost} /></span>
      </button>
      {/* In a portal, like every sheet opened from inside the page: a transformed ancestor would move a fixed sheet */}
      {open && createPortal(
        <Sheet open={open} onClose={onClose} title={<T s={C.rulesTitle} />} closeLabel={tx(S.common.close)} focusFirst={false}>
          <div className="space-y-4" data-testid="rules-sheet">
            <p className="text-subhead text-ink-2"><T s={C.rulesIntro} /></p>
            <ol className="space-y-2.5">
              {RULES.map((r, i) => (
                <li key={i} className="flex items-start gap-3 rounded-[14px] bg-grouped px-4 py-3">
                  <span aria-hidden="true" className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-sage-tint text-caption font-bold text-sage-ink">{i + 1}</span>
                  <span className="min-w-0 flex-1"><T s={r} /></span>
                </li>
              ))}
            </ol>
            {failed && <p role="alert" className="rounded-xl bg-alert-tint p-2.5 text-subhead text-alert-ink"><T s={C.rulesFailed} /></p>}
            <Button type="button" full onClick={agree} disabled={busy} data-testid="rules-agree"
              icon={busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}>
              <T s={C.rulesAgree} />
            </Button>
          </div>
        </Sheet>, document.body)}
    </>
  );
}
