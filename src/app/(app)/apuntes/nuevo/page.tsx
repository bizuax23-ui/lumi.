import { Suspense } from "react";
import type { Metadata } from "next";
import { requireUser } from "@/server/auth/session";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { UploadForm } from "@/components/documents/upload-form";
import { aiConfigured } from "@/server/env";

export const metadata: Metadata = { title: "Subir apuntes" };

async function Upload() {
  const user = await requireUser();
  return (
    <>
      <PageHeader
        eyebrow="Nuevo material"
        title="Sube tus apuntes"
        subtitle="Lumi lee el contenido y lo convierte en material para estudiar. Tus apuntes son privados hasta que decidas publicarlos."
      />
      <UploadForm defaultLevel={user.level ?? "eso"} favoriteSubjects={user.subjects ?? []} aiReady={aiConfigured()} />
    </>
  );
}

export default function NewDocumentPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Upload />
    </Suspense>
  );
}
