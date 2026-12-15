import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { publicPost, postInclude } from "@/lib/community";
import { blockedIds, notBlocked } from "@/lib/blocks";
import { S } from "@/lib/i18n/strings";
import { PageHeader } from "@/components/ui/PageHeader";
import GroupChat from "@/components/community/GroupChat";
import { groupText } from "@/components/community/groups";

export const dynamic = "force-dynamic";

export default async function GroupPage({ params }: { params: Promise<{ groupId: string }> }) {
  const { groupId } = await params;
  const user = await requireUser(`/community/${encodeURIComponent(groupId)}`);
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group) notFound();
  // Latest 200 messages, shown oldest → newest (like WhatsApp). Taking the FIRST 200 would hide new messages in busy groups.
  const posts = (await prisma.post.findMany({ where: { groupId, status: { not: "hidden" }, ...notBlocked(await blockedIds(user.id)) }, orderBy: { createdAt: "desc" }, take: 200, include: postInclude })).reverse();
  const text = groupText(group);
  return (
    <div>
      <PageHeader title={text.name} subtitle={text.description} back={{ href: "/community", label: S.community.allGroups }} wash="sun" />
      <div className="mx-auto max-w-[760px] px-4 sm:px-6">
        <GroupChat groupId={group.id} initial={posts.map(publicPost)} me={{ id: user.id, name: user.name, rules: !!user.communityRulesAt }} />
      </div>
    </div>
  );
}
