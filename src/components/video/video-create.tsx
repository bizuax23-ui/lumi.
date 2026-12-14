"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Clapperboard, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Notice } from "@/components/ui/primitives";

export function VideoCreate({ documentId, aiReady, withTopic }: { documentId?: string; aiReady: boolean; withTopic?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const [topic, setTopic] = React.useState("");
  if (!aiReady)
    return (
      <Notice tone="pending" icon={<Sparkles className="size-4" />} title="Vídeo-lecciones: pendiente de integración de IA">
        Lumi crea vídeo-lecciones animadas (escenas visuales, esquemas, fórmulas, preguntas y narración con subtítulos) a partir de un guion escrito por la IA. Configura ANTHROPIC_API_KEY para activarlas. No se usa ningún servicio de generación de vídeo realista.
      </Notice>
    );
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      {withTopic && <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Tema de la vídeo-lección" />}
      <Button
        variant="gradient"
        loading={busy}
        disabled={withTopic && !documentId && !topic.trim()}
        onClick={async () => {
          setBusy(true);
          try {
            const res = await fetch("/api/videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documentId: documentId ?? null, topic: topic || undefined }) });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            router.push(`/videos/${data.id}`);
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Error");
            setBusy(false);
          }
        }}
      >
        <Clapperboard className="size-4" /> {busy ? "Creando guion y escenas…" : "Crear vídeo-lección"}
      </Button>
    </div>
  );
}
