import { requireUser } from "@/server/auth/session";
import { getOwnedDocument } from "@/server/services/documents";
import { PublishControls } from "./publish-controls";

export async function PublishPanel({ documentId }: { documentId: string }) {
  const user = await requireUser();
  const doc = await getOwnedDocument(documentId, user.id);
  if (!doc) return null;
  return <PublishControls docId={doc.id} visibility={doc.visibility} moderation={doc.moderation} note={doc.moderationNote} />;
}
