"use client";
import { useState } from "react";
import { UserX } from "lucide-react";
import { S } from "@/lib/i18n/strings";
import { T, useTx } from "@/components/i18n/T";
import { List, ListRow } from "@/components/ui/List";
import { Button } from "@/components/ui/Button";
import { IconChip } from "@/components/ui/Card";

const ST = S.settings;

/** Settings → Blocked members (lib/blocks.ts): unblock someone blocked in the community. Hidden when the list is empty. */
export function BlockedMembers({ initial }: { initial: { id: string; name: string }[] }) {
  const tx = useTx();
  const [list, setList] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  if (!list.length) return null;

  async function unblock(id: string) {
    setBusy(id); setFailed(false);
    try {
      const res = await fetch("/api/blocks", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: id }) });
      if (!res.ok) throw new Error(String(res.status));
      setList((l) => l.filter((x) => x.id !== id));
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <List header={<T s={ST.blocked} />} footer={<T s={failed ? ST.unblockFailed : ST.blockedHint} />} icon={<UserX size={18} />} hue="rose" testId="blocked-members">
      {list.map((m) => (
        <ListRow key={m.id} icon={<IconChip hue="rose"><UserX size={17} /></IconChip>} testId="blocked-member"
          title={m.name ? <span dir="auto">{m.name}</span> : <T s={ST.memberNoName} />}
          accessory={
            <Button size="sm" variant="ghost" disabled={busy === m.id} onClick={() => unblock(m.id)} data-testid="unblock" aria-label={`${tx(ST.unblock)} · ${m.name || tx(ST.memberNoName)}`}>
              <T s={ST.unblock} />
            </Button>
          } />
      ))}
    </List>
  );
}
