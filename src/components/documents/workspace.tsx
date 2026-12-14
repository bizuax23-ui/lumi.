"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  MessageCircleQuestion,
  Headphones,
  Sparkles,
  MoreHorizontal,
  Pencil,
  Trash2,
  Globe2,
  FileDown,
  RefreshCw,
  AlertTriangle,
  Loader2,
  Layers,
  Wand2,
  Lock,
  ScanText,
} from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, Notice, Input, Textarea, Select, Field } from "@/components/ui/primitives";
import { EngineBadge, SubjectIcon } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger, TabsContent, Menu, MenuTrigger, MenuContent, MenuItem, MenuSeparator, Dialog, DialogContent } from "@/components/ui/overlays";
import { Mascot } from "@/components/brand/logo";
import { cn, formatBytes, pluralize } from "@/lib/utils";
import { getSubject, getLevelName, SUBJECTS, LEVELS } from "@/lib/subjects";
import { AI_MATERIALS, MATERIAL_LABELS, type AIMaterialKind } from "@/lib/material-schemas";
import { deleteDocumentAction, updateDocumentAction } from "@/actions/documents";
import { createDeckFromDocumentAction } from "@/actions/flashcards";
import {
  SummaryView,
  SectionsView,
  ConceptsView,
  ConceptMap,
  QuestionsView,
  FlashcardsPreview,
  ExamplesView,
  StudyGuideView,
  TextView,
  outlineFromAI,
  type LocalAnalysisView,
} from "./material-views";

export type MaterialState = { status: "generating" | "ready" | "failed"; engine: string; content: unknown; error: string; updatedAt: string };

export type WorkspaceDoc = {
  id: string;
  title: string;
  description: string;
  subject: string;
  level: string;
  kind: string;
  status: string;
  statusDetail: string;
  extraction: string;
  pageCount: number;
  wordCount: number;
  sizeBytes: number;
  fileCount: number;
  visibility: string;
  moderation: string;
};

const PAGE_LABEL: Record<string, string> = { pdf: "p.", pptx: "diap.", image: "foto", docx: "sec.", text: "sec." };
const METHOD_LABEL: Record<string, string> = {
  "pdf-text": "Texto del PDF",
  docx: "Documento Word",
  pptx: "Presentación",
  text: "Texto",
  "ocr-ai": "Transcrito con IA (OCR)",
  "ocr-tesseract": "OCR local (Tesseract)",
};

type TabKey =
  | "resumen"
  | "explicacion"
  | "conceptos"
  | "esquema"
  | "preguntas"
  | "flashcards"
  | "ejemplos"
  | "guia"
  | "practicar"
  | "escuchar"
  | "video"
  | "texto";

const TAB_MATERIAL: Partial<Record<TabKey, AIMaterialKind>> = {
  resumen: "summary",
  explicacion: "sections",
  conceptos: "concepts",
  esquema: "outline",
  preguntas: "questions",
  flashcards: "flashcards",
  ejemplos: "examples",
  guia: "study_guide",
};

export function DocumentWorkspace({
  doc,
  analysis,
  materials: initialMaterials,
  pages,
  isOwner,
  aiReady,
  initialTab,
  panels,
  communityBar,
}: {
  doc: WorkspaceDoc;
  analysis: LocalAnalysisView | null;
  materials: Partial<Record<AIMaterialKind, MaterialState>>;
  pages: { page: number; text: string }[];
  isOwner: boolean;
  aiReady: boolean;
  initialTab?: string;
  panels: { practice: React.ReactNode; audio: React.ReactNode; video: React.ReactNode; publish?: React.ReactNode };
  communityBar?: React.ReactNode;
}) {
  const router = useRouter();
  const subject = getSubject(doc.subject);
  const pageLabel = PAGE_LABEL[doc.kind] ?? "p.";
  const [tab, setTab] = React.useState<TabKey>((initialTab as TabKey) || "resumen");
  const [focusPage, setFocusPage] = React.useState<number | null>(null);
  const [materials, setMaterials] = React.useState(initialMaterials);
  const [pending, setPending] = React.useState<Partial<Record<AIMaterialKind, boolean>>>({});
  const [errors, setErrors] = React.useState<Partial<Record<AIMaterialKind, string>>>({});
  const [batch, setBatch] = React.useState<{ done: number; total: number } | null>(null);
  const [editOpen, setEditOpen] = React.useState(false);
  const [reprocessing, setReprocessing] = React.useState(false);

  React.useEffect(() => setMaterials(initialMaterials), [initialMaterials]);

  const onCite = React.useCallback((page: number) => {
    setFocusPage(page);
    setTab("texto");
  }, []);

  const generate = React.useCallback(
    async (kind: AIMaterialKind) => {
      setPending((p) => ({ ...p, [kind]: true }));
      setErrors((e) => ({ ...e, [kind]: undefined }));
      try {
        const res = await fetch(`/api/documents/${doc.id}/materials`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? "No se pudo generar.");
        setMaterials((m) => ({
          ...m,
          [kind]: { status: "ready", engine: data.material.engine, content: data.material.content, error: "", updatedAt: data.material.updatedAt },
        }));
        return true;
      } catch (e) {
        setErrors((er) => ({ ...er, [kind]: e instanceof Error ? e.message : "Error" }));
        return false;
      } finally {
        setPending((p) => ({ ...p, [kind]: false }));
      }
    },
    [doc.id],
  );

  const generateAll = async () => {
    const todo = AI_MATERIALS.filter((k) => materials[k]?.status !== "ready");
    if (!todo.length) return toast.success("Ya tienes todo el material generado.");
    setBatch({ done: 0, total: todo.length });
    let next = 0;
    let ok = 0;
    const worker = async () => {
      while (next < todo.length) {
        const k = todo[next++];
        if (await generate(k)) ok++;
        setBatch((b) => (b ? { ...b, done: b.done + 1 } : b));
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setBatch(null);
    if (ok === todo.length) toast.success("¡Material de estudio listo! ✨");
    else toast.error(`Se generaron ${ok} de ${todo.length} materiales. Puedes reintentar los que fallaron.`);
  };

  const reprocess = async () => {
    setReprocessing(true);
    const res = await fetch(`/api/documents/${doc.id}/process`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    setReprocessing(false);
    if (data.status === "ready") toast.success("Documento procesado.");
    else toast.error(data.detail || data.error || "No se pudo procesar.");
    router.refresh();
  };

  const notReady = doc.status !== "ready";

  /** Shared wrapper for tabs backed by an AI material with an optional local fallback. */
  const MaterialTab = ({ kind, local, children }: { kind: AIMaterialKind; local?: React.ReactNode; children: (content: unknown) => React.ReactNode }) => {
    const m = materials[kind];
    const isPending = pending[kind] || (m?.status === "generating" && !errors[kind] && Date.now() - new Date(m.updatedAt).getTime() < 5 * 60_000);
    const err = errors[kind] ?? (m?.status === "failed" ? m.error : undefined);
    const hasAI = m?.status === "ready" || (m?.content && m.status !== "failed");
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {hasAI ? <EngineBadge engine={m!.engine} /> : local ? <EngineBadge engine="local" /> : <span />}
          {aiReady && !isPending && (
            <Button size="sm" variant={hasAI ? "ghost" : "gradient"} onClick={() => generate(kind)}>
              {hasAI ? <RefreshCw className="size-4" /> : <Sparkles className="size-4" />}
              {hasAI ? "Regenerar" : `Generar ${MATERIAL_LABELS[kind].toLowerCase()} con IA`}
            </Button>
          )}
        </div>
        {err && !isPending && (
          <Notice tone="danger" icon={<AlertTriangle className="size-4" />} title="No se pudo generar" action={aiReady ? <Button size="sm" variant="secondary" onClick={() => generate(kind)}>Reintentar</Button> : undefined}>
            {err}
          </Notice>
        )}
        {isPending ? (
          <div className="card flex flex-col items-center gap-3 py-14 text-center">
            <Mascot size={64} mood="thinking" />
            <p className="font-bold">Lumi está preparando tu {MATERIAL_LABELS[kind].toLowerCase()}…</p>
            <p className="max-w-sm text-sm text-fg-muted">Leyendo tus apuntes con calma para no inventarse nada. Suele tardar entre 20 y 60 segundos.</p>
            <Loader2 className="size-5 animate-spin text-brand-500" />
          </div>
        ) : hasAI ? (
          children(m!.content)
        ) : (
          <>
            {!aiReady && (
              <Notice tone="pending" icon={<Sparkles className="size-4" />} title={local ? "Versión básica (sin IA)" : "Pendiente de integración de IA"}>
                {local
                  ? `Esto lo ha generado el motor local de Lumi a partir del texto, sin IA. Con la IA configurada (ANTHROPIC_API_KEY) obtendrás ${MATERIAL_LABELS[kind].toLowerCase()} explicado y adaptado a tu nivel.`
                  : `${MATERIAL_LABELS[kind]} necesita la IA, que no está configurada en este servidor (falta ANTHROPIC_API_KEY).`}
              </Notice>
            )}
            {local ?? (aiReady && (
              <div className="card flex flex-col items-center gap-3 py-12 text-center">
                <Mascot size={56} mood="happy" />
                <p className="font-bold">Aún no has generado {MATERIAL_LABELS[kind].toLowerCase()}</p>
                <Button variant="gradient" onClick={() => generate(kind)}>
                  <Sparkles className="size-4" /> Generar ahora
                </Button>
              </div>
            ))}
          </>
        )}
      </div>
    );
  };

  const readyCount = AI_MATERIALS.filter((k) => materials[k]?.status === "ready").length;
  const localCards = analysis?.flashcards ?? [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <header className="card relative overflow-hidden p-5 sm:p-6">
        <div className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full opacity-20 blur-3xl" style={{ background: subject.color }} />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start">
          <SubjectIcon subject={doc.subject} size={56} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold" style={{ color: subject.color }}>
                {subject.name}
              </span>
              <span className="text-fg-subtle">·</span>
              <span className="text-fg-muted">{getLevelName(doc.level)}</span>
              {doc.visibility === "public" ? (
                <Badge tone="mint">
                  <Globe2 className="size-3" /> Publicado
                </Badge>
              ) : (
                isOwner && (
                  <Badge tone="neutral">
                    <Lock className="size-3" /> Privado
                  </Badge>
                )
              )}
            </div>
            <h1 className="text-2xl leading-tight font-extrabold sm:text-[1.9rem]">{doc.title}</h1>
            {doc.description && <p className="mt-1 text-fg-muted">{doc.description}</p>}
            <p className="mt-2 text-xs text-fg-subtle">
              {doc.pageCount > 0 && `${pluralize(doc.pageCount, "página", "páginas")} · `}
              {doc.wordCount.toLocaleString("es-ES")} palabras · {analysis ? `${analysis.readingMinutes} min de lectura · ` : ""}
              {METHOD_LABEL[doc.extraction] ?? doc.extraction} · {formatBytes(doc.sizeBytes)}
            </p>
          </div>
          {isOwner && (
            <Menu>
              <MenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Más opciones" className="absolute top-0 right-0 sm:static">
                  <MoreHorizontal className="size-5" />
                </Button>
              </MenuTrigger>
              <MenuContent align="end">
                <MenuItem onSelect={() => setEditOpen(true)}>
                  <Pencil className="size-4" /> Editar datos
                </MenuItem>
                <MenuItem onSelect={() => setTab("texto")}>
                  <FileDown className="size-4" /> Ver original
                </MenuItem>
                <MenuItem onSelect={reprocess}>
                  <RefreshCw className="size-4" /> Volver a procesar
                </MenuItem>
                <MenuSeparator />
                <MenuItem
                  danger
                  onSelect={async () => {
                    if (!confirm("¿Eliminar este documento y todo su material? No se puede deshacer.")) return;
                    const r = await deleteDocumentAction(doc.id);
                    if (r?.error) toast.error(r.error);
                  }}
                >
                  <Trash2 className="size-4" /> Eliminar
                </MenuItem>
              </MenuContent>
            </Menu>
          )}
        </div>

        {!notReady && (
          <div className="relative mt-5 flex flex-wrap gap-2">
            <Link href={`/tutor/nuevo?doc=${doc.id}`} className={buttonClasses({ variant: "gradient" })}>
              <MessageCircleQuestion className="size-4" /> Preguntar al tutor
            </Link>
            <Button variant="secondary" onClick={() => setTab("escuchar")}>
              <Headphones className="size-4" /> Escuchar explicación
            </Button>
            <Button variant="secondary" onClick={() => setTab("practicar")}>
              <Wand2 className="size-4" /> Practicar
            </Button>
            {aiReady && readyCount < AI_MATERIALS.length && (
              <Button variant="soft" onClick={generateAll} disabled={!!batch}>
                {batch ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                {batch ? `Generando ${batch.done}/${batch.total}…` : "Generar todo con IA"}
              </Button>
            )}
          </div>
        )}
        {communityBar && <div className="relative mt-4 border-t border-line pt-4">{communityBar}</div>}
      </header>

      {/* Processing states */}
      {doc.status === "needs_ocr" && (
        <Notice tone="warning" icon={<ScanText className="size-4" />} title="Este documento necesita reconocimiento de texto (OCR)" action={isOwner ? <Button size="sm" variant="secondary" loading={reprocessing} onClick={reprocess}>Reintentar</Button> : undefined}>
          {doc.statusDetail}
        </Notice>
      )}
      {doc.status === "failed" && (
        <Notice tone="danger" icon={<AlertTriangle className="size-4" />} title="No se pudo procesar el documento" action={isOwner ? <Button size="sm" variant="secondary" loading={reprocessing} onClick={reprocess}>Reintentar</Button> : undefined}>
          {doc.statusDetail}
        </Notice>
      )}
      {(doc.status === "uploaded" || doc.status === "processing") && (
        <Notice tone="info" icon={<Loader2 className="size-4 animate-spin" />} title="Procesando…" action={isOwner ? <Button size="sm" variant="secondary" loading={reprocessing} onClick={reprocess}>Procesar ahora</Button> : undefined}>
          Estamos leyendo el contenido de tu documento.
        </Notice>
      )}
      {doc.status === "ready" && doc.statusDetail && (
        <Notice tone="warning" icon={<AlertTriangle className="size-4" />}>
          {doc.statusDetail}
        </Notice>
      )}
      {isOwner && panels.publish}

      {!notReady && analysis && (
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
          <div className="sticky top-[68px] z-20 -mx-4 bg-bg/85 px-4 py-2 backdrop-blur-xl sm:mx-0 sm:rounded-2xl sm:px-0 lg:top-[76px]">
            <TabsList>
              {(
                [
                  ["resumen", "Resumen"],
                  ["explicacion", "Explicación"],
                  ["conceptos", "Conceptos"],
                  ["esquema", "Esquema"],
                  ["preguntas", "Preguntas"],
                  ["flashcards", "Flashcards"],
                  ["practicar", "Practicar"],
                  ["escuchar", "Escuchar"],
                  ["video", "Vídeo"],
                  ["ejemplos", "Ejemplos"],
                  ["guia", "Guía de estudio"],
                  ["texto", "Texto original"],
                ] as const
              ).map(([k, label]) => {
                const mk = TAB_MATERIAL[k];
                const busy = mk && pending[mk];
                const ready = mk && materials[mk]?.status === "ready";
                return (
                  <TabsTrigger key={k} value={k}>
                    {label}
                    {busy ? <Loader2 className="size-3 animate-spin" /> : ready ? <span className="size-1.5 rounded-full bg-brand-500" /> : null}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>

          <div className="mt-4">
            <TabsContent value="resumen">
              <MaterialTab kind="summary" local={<SummaryView local={analysis} onCite={onCite} pageLabel={pageLabel} />}>
                {(c) => <SummaryView ai={c as never} local={analysis} onCite={onCite} pageLabel={pageLabel} />}
              </MaterialTab>
            </TabsContent>
            <TabsContent value="explicacion">
              <MaterialTab kind="sections" local={<SectionsView local={analysis} onCite={onCite} pageLabel={pageLabel} />}>
                {(c) => <SectionsView ai={c as never} local={analysis} onCite={onCite} pageLabel={pageLabel} />}
              </MaterialTab>
            </TabsContent>
            <TabsContent value="conceptos">
              <MaterialTab kind="concepts" local={<ConceptsView local={analysis} onCite={onCite} pageLabel={pageLabel} />}>
                {(c) => <ConceptsView ai={c as never} local={analysis} onCite={onCite} pageLabel={pageLabel} />}
              </MaterialTab>
            </TabsContent>
            <TabsContent value="esquema">
              <MaterialTab kind="outline" local={<ConceptMap tree={analysis.outline} onCite={onCite} />}>
                {(c) => <ConceptMap tree={outlineFromAI(c as never)} links={(c as { links: never }).links} onCite={onCite} />}
              </MaterialTab>
            </TabsContent>
            <TabsContent value="preguntas">
              <MaterialTab kind="questions" local={<QuestionsView local={analysis} onCite={onCite} pageLabel={pageLabel} />}>
                {(c) => <QuestionsView ai={c as never} local={analysis} onCite={onCite} pageLabel={pageLabel} />}
              </MaterialTab>
            </TabsContent>
            <TabsContent value="flashcards">
              <MaterialTab
                kind="flashcards"
                local={
                  <div className="space-y-4">
                    <DeckCta docId={doc.id} source="local" count={localCards.length} />
                    <FlashcardsPreview cards={localCards} />
                  </div>
                }
              >
                {(c) => {
                  const cards = (c as { cards: { front: string; back: string }[] }).cards;
                  return (
                    <div className="space-y-4">
                      <DeckCta docId={doc.id} source="ai" count={cards.length} />
                      <FlashcardsPreview cards={cards} />
                    </div>
                  );
                }}
              </MaterialTab>
            </TabsContent>
            <TabsContent value="ejemplos">
              <MaterialTab kind="examples">{(c) => <ExamplesView ai={c as never} onCite={onCite} pageLabel={pageLabel} />}</MaterialTab>
            </TabsContent>
            <TabsContent value="guia">
              <MaterialTab kind="study_guide">{(c) => <StudyGuideView ai={c as never} docId={doc.id} />}</MaterialTab>
            </TabsContent>
            <TabsContent value="practicar">{panels.practice}</TabsContent>
            <TabsContent value="escuchar">{panels.audio}</TabsContent>
            <TabsContent value="video">{panels.video}</TabsContent>
            <TabsContent value="texto">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-fg-muted">Texto extraído de tu documento ({METHOD_LABEL[doc.extraction] ?? doc.extraction}).</p>
                <div className="flex gap-2">
                  {Array.from({ length: Math.min(doc.fileCount, 20) }).map((_, i) => (
                    <a key={i} href={`/api/documents/${doc.id}/file/${i}`} target="_blank" rel="noopener" className={buttonClasses({ variant: "secondary", size: "sm" })}>
                      <FileDown className="size-4" /> {doc.fileCount > 1 ? `Foto ${i + 1}` : "Abrir original"}
                    </a>
                  ))}
                </div>
              </div>
              <TextView pages={pages} pageLabel={pageLabel} focusPage={focusPage} />
            </TabsContent>
          </div>
        </Tabs>
      )}

      {isOwner && <EditDialog doc={doc} open={editOpen} onOpenChange={setEditOpen} />}
    </div>
  );
}

function DeckCta({ docId, source, count }: { docId: string; source: "ai" | "local"; count: number }) {
  const [busy, setBusy] = React.useState(false);
  const router = useRouter();
  if (!count) return null;
  return (
    <div className="flex flex-col items-start gap-3 rounded-3xl bg-brand-gradient p-5 text-white shadow-pop sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="flex items-center gap-2 font-bold">
          <Layers className="size-5" /> {count} tarjetas listas
        </p>
        <p className="text-sm opacity-85">Estúdialas con repetición espaciada: Lumi te las enseña justo antes de que las olvides.</p>
      </div>
      <Button
        variant="secondary"
        className="border-0 bg-white text-brand-700 hover:bg-white/90"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          const r = await createDeckFromDocumentAction(docId, source);
          setBusy(false);
          if ("error" in r) return toast.error(r.error);
          toast.success(r.created ? "Mazo creado ✨" : "Ya tenías este mazo");
          router.push(`/repaso/${r.deckId}`);
        }}
      >
        Estudiar con repaso espaciado
      </Button>
    </div>
  );
}

function EditDialog({ doc, open, onOpenChange }: { doc: WorkspaceDoc; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [busy, setBusy] = React.useState(false);
  const [form, setForm] = React.useState({ title: doc.title, description: doc.description, subject: doc.subject, level: doc.level });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Editar documento">
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const r = await updateDocumentAction({ id: doc.id, ...form });
            setBusy(false);
            if ("error" in r) return toast.error(r.error);
            toast.success("Guardado");
            onOpenChange(false);
          }}
        >
          <Field label="Título" htmlFor="e-title">
            <Input id="e-title" value={form.title} maxLength={140} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label="Descripción" htmlFor="e-desc">
            <Textarea id="e-desc" rows={3} maxLength={600} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Asignatura" htmlFor="e-sub">
              <Select id="e-sub" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
                {SUBJECTS.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.emoji} {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nivel" htmlFor="e-lvl">
              <Select id="e-lvl" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                {LEVELS.map((l) => (
                  <option key={l.slug} value={l.slug}>
                    {l.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={busy}>
              Guardar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

