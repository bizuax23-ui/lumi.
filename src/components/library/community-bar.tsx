import { requireUser } from "@/server/auth/session";
import { communityState } from "@/server/services/library";
import { CommunityControls } from "./community-controls";

export async function CommunityBar({ documentId }: { documentId: string }) {
  const user = await requireUser();
  const st = await communityState(documentId, user.id);
  if (!st) return null;
  return (
    <CommunityControls
      docId={documentId}
      ownerId={st.ownerId}
      author={{ name: st.authorName, username: st.authorUsername, color: st.authorColor }}
      stats={{ ratingAvg: st.ratingAvg, ratingCount: st.ratingCount, saveCount: st.saveCount, viewCount: st.viewCount }}
      saved={st.saved}
      myRating={st.myRating}
      following={st.following}
      isOwner={st.isOwner}
      isMod={user.role !== "student"}
      meId={user.id}
      comments={st.comments.map((c) => ({ ...c, createdAt: c.createdAt.toISOString() }))}
    />
  );
}
