"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Mic2, Users, Zap, BookOpenText, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Notice, Input } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { style: "clase", icon: Mic2, title: "Clase explicada", desc: "8-12 min · un profesor te lo explica paso a paso", color: "#7a52ff" },
  { style: "podcast", icon: Users, title: "Pódcast a dos voces", desc: "~10 min · conversación con preguntas y ejemplos", color: "#ec4899" },
  { style: "resumen", icon: Zap, title: "Resumen en audio", desc: "~3 min · lo imprescindible", color: "#f59e0b" },
] as const;

export function AudioCreate({ documentId, aiReady, serverVoice, withTopic }: { documentId?: string; aiReady: boolean; serverVoice: boolean; withTopic?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [topic, setTopic] = React.useState("");

  const create = async (style: string) => {
    setBusy(style);
    try {
      const res = await fetch("/api/audio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: documentId ?? null, topic: topic || undefined, style }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success("¡Audio listo! Dale al play ▶️");
      router.push(`${location.pathname}?tab=escuchar&play=${data.id}`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear el audio.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {withTopic && aiReady && <Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="¿Sobre qué tema quieres escuchar una explicación?" />}
      <div className="grid gap-3 sm:grid-cols-3">
        {OPTIONS.map((o) => (
          <button
            key={o.style}
            disabled={!aiReady || !!busy || (withTopic && !documentId && !topic.trim())}
            onClick={() => create(o.style)}
            className="card card-hover flex flex-col items-start gap-3 p-4 text-left disabled:pointer-events-none disabled:opacity-50"
          >
            <span className="grid size-11 place-items-center rounded-2xl text-white" style={{ background: o.color }}>
              {busy === o.style ? <Loader2 className="size-5 animate-spin" /> : <o.icon className="size-5" />}
            </span>
            <span>
              <span className="block font-bold">{o.title}</span>
              <span className="text-sm text-fg-muted">{busy === o.style ? "Escribiendo el guion…" : o.desc}</span>
            </span>
          </button>
        ))}
      </div>
      {busy && <p className="text-sm text-fg-muted">Lumi primero escribe un guion didáctico (no lee tus apuntes tal cual). Tarda menos de un minuto.</p>}
      {!aiReady && (
        <Notice tone="pending" icon={<Sparkles className="size-4" />} title="Clases en audio: pendiente de integración de IA">
          Para que Lumi escriba el guion explicativo hace falta configurar la IA (ANTHROPIC_API_KEY).
          {documentId && " Mientras tanto, puedes escuchar las ideas clave detectadas en tus apuntes."}
        </Notice>
      )}
      {!aiReady && documentId && (
        <Button variant="secondary" loading={busy === "local"} onClick={() => create("local")}>
          <BookOpenText className="size-4" /> Escuchar las ideas clave (lectura sin IA)
        </Button>
      )}
      <p className={cn("text-xs text-fg-subtle")}>
        {serverVoice ? "Voces naturales generadas en el servidor." : "Se usará la voz de tu dispositivo. Para voces naturales, configura un servicio de voz (OpenAI o ElevenLabs)."} Puedes
        cambiar la velocidad, pausar y seguir donde lo dejaste.
      </p>
    </div>
  );
}
