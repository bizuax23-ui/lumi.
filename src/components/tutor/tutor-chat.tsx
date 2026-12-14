"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import {
  ArrowUp,
  Square,
  ImagePlus,
  X,
  ChevronLeft,
  Copy,
  Volume2,
  RefreshCw,
  FileText,
  Plus,
  Check,
  ChevronDown,
  Trash2,
  Pencil,
  MoreHorizontal,
  AlertTriangle,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/ui/markdown";
import { Notice } from "@/components/ui/primitives";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger, Dialog, DialogContent } from "@/components/ui/overlays";
import { LogoMark } from "@/components/brand/logo";
import { useAudioPlayer } from "@/components/audio/player-provider";
import { answerTutorQuizAction, deleteConversationAction, renameConversationAction, setConversationDocumentsAction } from "@/actions/tutor";
import { cn } from "@/lib/utils";
import { getSubject } from "@/lib/subjects";
import type { TutorMode } from "@/lib/types";
import { TutorQuiz } from "./tutor-quiz";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: string[];
  meta?: { engine?: string; error?: string; quizAnswered?: Record<string, { choice: number; correct: boolean }> };
  pending?: boolean;
};

type Mode = { id: TutorMode; label: string; emoji: string; hint: string };

const FOLLOW_UPS = [
  { label: "No lo entiendo 😕", text: "No lo he entendido. ¿Me lo explicas de otra forma, más fácil?" },
  { label: "Dame un ejemplo", text: "Dame un ejemplo concreto de la vida real." },
  { label: "Hazme un esquema", text: "Hazme un esquema visual de esto." },
  { label: "Paso a paso", text: "Explícamelo paso a paso, despacio." },
  { label: "Ponme un ejercicio", text: "Ponme un ejercicio para practicar esto (sin darme la solución todavía)." },
  { label: "¿Lo he entendido?", text: "Hazme una pregunta para comprobar si lo he entendido." },
];

async function fileToImage(file: File): Promise<{ mime: string; data: string; preview: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const preview = canvas.toDataURL("image/jpeg", 0.85);
  return { mime: "image/jpeg", data: preview.split(",")[1], preview };
}

export function TutorChat({
  conversation,
  initialMessages,
  modes,
  docs,
  myDocs,
  aiReady,
  initialQuestion,
  userName,
}: {
  conversation: { id: string; title: string; mode: TutorMode; subject: string };
  initialMessages: ChatMessage[];
  modes: Mode[];
  docs: { id: string; title: string; subject: string; kind: string }[];
  myDocs: { id: string; title: string; subject: string }[];
  aiReady: boolean;
  initialQuestion?: string;
  userName: string;
}) {
  const router = useRouter();
  const player = useAudioPlayer();
  const [messages, setMessages] = React.useState<ChatMessage[]>(initialMessages);
  const [input, setInput] = React.useState("");
  const [images, setImages] = React.useState<{ mime: string; data: string; preview: string }[]>([]);
  const [mode, setMode] = React.useState<TutorMode>(conversation.mode);
  const [streaming, setStreaming] = React.useState(false);
  const [docsOpen, setDocsOpen] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const stickToBottom = React.useRef(true);
  const sentInitial = React.useRef(false);
  const currentMode = modes.find((m) => m.id === mode) ?? modes[0];

  const scrollToBottom = React.useCallback((smooth = true) => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  React.useEffect(() => scrollToBottom(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => scrollToBottom(), [messages, scrollToBottom]);

  const send = React.useCallback(
    async (text: string, opts: { regenerate?: boolean } = {}) => {
      const content = text.trim();
      if ((!content && !opts.regenerate) || streaming) return;
      const sentImages = images;
      setInput("");
      setImages([]);
      stickToBottom.current = true;
      const tempId = `tmp-${Date.now()}`;
      setMessages((m) => {
        let base = m;
        if (opts.regenerate && base[base.length - 1]?.role === "assistant") base = base.slice(0, -1);
        return [
          ...base,
          ...(opts.regenerate ? [] : [{ id: `u-${Date.now()}`, role: "user" as const, content, images: sentImages.map((i) => i.preview) }]),
          { id: tempId, role: "assistant" as const, content: "", pending: true },
        ];
      });
      setStreaming(true);
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      try {
        const res = await fetch(`/api/tutor/${conversation.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: content || "(regenerar)",
            mode,
            regenerate: opts.regenerate,
            images: sentImages.map(({ mime, data }) => ({ mime, data })),
          }),
          signal: ctrl.signal,
        });
        if (!res.ok || !res.body) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error ?? "No se pudo contactar con el tutor.");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = "";
        let acc = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const lineText = buf.slice(0, nl);
            buf = buf.slice(nl + 1);
            if (!lineText.trim()) continue;
            const ev = JSON.parse(lineText) as { t: string; v?: string; id?: string; engine?: string };
            if (ev.t === "text") {
              acc += ev.v ?? "";
              setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, content: acc } : x)));
            } else if (ev.t === "done") {
              setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, id: ev.id!, pending: false, meta: { engine: ev.engine } } : x)));
            } else if (ev.t === "error") {
              setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, pending: false, meta: { error: ev.v } } : x)));
            }
          }
        }
        if (messages.length === 0) router.refresh();
      } catch (e) {
        if ((e as Error).name === "AbortError") {
          setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, pending: false } : x)));
        } else {
          setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, pending: false, meta: { error: e instanceof Error ? e.message : "Error" } } : x)));
        }
      } finally {
        setStreaming(false);
        abortRef.current = null;
        textareaRef.current?.focus();
      }
    },
    [conversation.id, images, mode, streaming, router, messages.length],
  );

  React.useEffect(() => {
    if (initialQuestion && !sentInitial.current && initialMessages.length === 0) {
      sentInitial.current = true;
      void send(initialQuestion);
      router.replace(`/tutor/${conversation.id}`, { scroll: false });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const answerQuiz = async (msgId: string, key: string, choice: number, correct: boolean, concept: string, q: { question: string; options: string[]; correct: number }) => {
    setMessages((m) => m.map((x) => (x.id === msgId ? { ...x, meta: { ...x.meta, quizAnswered: { ...(x.meta?.quizAnswered ?? {}), [key]: { choice, correct } } } } : x)));
    const r = await answerTutorQuizAction(msgId, key, choice, correct, concept);
    if ("error" in r && r.error) toast.error(r.error);
    if (!correct) {
      // Ask the tutor to diagnose the error right away (it sees the answer in the history).
      setTimeout(() => send(`En la pregunta «${q.question}» he elegido «${q.options[choice]}» y la correcta era «${q.options[q.correct]}». ¿Dónde está mi error de razonamiento? Explícamelo de otra forma.`), 900);
    }
  };

  const listen = (m: ChatMessage) => {
    const plain = m.content
      .replace(/```quiz[\s\S]*?```/g, "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/^:::\w*\s*$/gm, "")
      .replace(/\$\$?([^$]+)\$\$?/g, "$1")
      .replace(/[#*_`>|]/g, "")
      .replace(/\[(p\.|diap\.|foto|sección)\s*\d+[^\]]*\]/g, "");
    player.load({ id: `chat-${m.id}`, title: "Explicación del tutor", subtitle: conversation.title, engine: "browser", segments: [{ speaker: "A", text: plain }], persist: false }, true);
  };

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const subject = getSubject(conversation.subject || docs[0]?.subject);

  const suggestions = docs.length
    ? [
        `Explícame el tema de «${docs[0].title}» desde cero`,
        "¿Cuáles son las ideas más importantes de mis apuntes?",
        "Hazme un esquema visual del tema",
        "Ponme a prueba con preguntas tipo examen",
      ]
    : ["Explícame las ecuaciones de segundo grado desde cero", "¿Qué es la fotosíntesis? Con un ejemplo", "Ayúdame a entender la diferencia entre mitosis y meiosis", "Corrige este ejercicio que he hecho"];

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-4rem)] flex-col sm:-mx-6 lg:-mx-8 lg:h-[calc(100dvh-4.5rem)]">
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-line bg-surface/80 px-3 py-2.5 backdrop-blur-xl sm:px-5">
        <Link href="/tutor" className="grid size-9 shrink-0 place-items-center rounded-xl hover:bg-surface-2" aria-label="Volver">
          <ChevronLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold sm:text-base">{conversation.title}</p>
          <button onClick={() => setDocsOpen(true)} className="flex max-w-full items-center gap-1 truncate text-xs text-fg-muted hover:text-fg">
            {docs.length ? (
              <>
                <BookOpen className="size-3.5 shrink-0" style={{ color: subject.color }} />
                <span className="truncate">{docs.map((d) => d.title).join(" · ")}</span>
              </>
            ) : (
              <>
                <Plus className="size-3.5" /> Añadir apuntes como fuente
              </>
            )}
          </button>
        </div>
        <Menu>
          <MenuTrigger asChild>
            <Button variant="secondary" size="sm" className="shrink-0">
              <span>{currentMode.emoji}</span>
              <span className="hidden sm:inline">{currentMode.label}</span>
              <ChevronDown className="size-3.5" />
            </Button>
          </MenuTrigger>
          <MenuContent align="end" className="w-72">
            {modes.map((m) => (
              <MenuItem key={m.id} onSelect={() => setMode(m.id)}>
                <span className="text-lg">{m.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{m.label}</span>
                  <span className="block text-xs text-fg-subtle">{m.hint}</span>
                </span>
                {mode === m.id && <Check className="size-4 text-brand-500" />}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
        <Menu>
          <MenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="Opciones">
              <MoreHorizontal className="size-5" />
            </Button>
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem onSelect={() => setDocsOpen(true)}>
              <FileText className="size-4" /> Apuntes de la conversación
            </MenuItem>
            <MenuItem
              onSelect={async () => {
                const t = prompt("Nuevo título", conversation.title);
                if (t) await renameConversationAction(conversation.id, t);
              }}
            >
              <Pencil className="size-4" /> Renombrar
            </MenuItem>
            <MenuSeparator />
            <MenuItem danger onSelect={async () => confirm("¿Borrar esta conversación?") && (await deleteConversationAction(conversation.id))}>
              <Trash2 className="size-4" /> Borrar conversación
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
        }}
        className="flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 sm:px-6">
          {!aiReady && (
            <Notice tone="pending" icon={<Sparkles className="size-4" />} title="Tutor IA pendiente de integración">
              El tutor necesita la IA, que no está configurada en este servidor (falta ANTHROPIC_API_KEY). Mientras tanto, si añades apuntes, te mostraré los fragmentos que hablan de lo que preguntes.
            </Notice>
          )}
          {messages.length === 0 && (
            <div className="py-6 text-center">
              <div className="mx-auto mb-4 grid size-20 animate-float place-items-center rounded-[28px] bg-brand-gradient shadow-pop">
                <LogoMark size={48} className="[&_*]:fill-white" />
              </div>
              <h2 className="font-display text-2xl font-extrabold">Hola, {userName.split(" ")[0]}. ¿Qué quieres entender?</h2>
              <p className="mx-auto mt-1 max-w-md text-fg-muted">
                {currentMode.emoji} {currentMode.hint}. {docs.length ? "Usaré tus apuntes como fuente principal y te diré la página." : ""}
              </p>
              <div className="mx-auto mt-6 grid max-w-xl gap-2 sm:grid-cols-2">
                {suggestions.map((s) => (
                  <button key={s} onClick={() => send(s)} className="card card-hover p-3 text-left text-sm font-semibold">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) =>
            m.role === "user" ? (
              <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
                <div className="max-w-[85%] space-y-2">
                  {m.images?.length ? (
                    <div className="flex justify-end gap-2">
                      {m.images.map((src, i) =>
                        src ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={i} src={src} alt="Imagen adjunta" className="max-h-48 rounded-2xl border border-line object-cover" />
                        ) : (
                          <span key={i} className="flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold text-fg-muted">
                            <ImagePlus className="size-3.5" /> Imagen adjunta
                          </span>
                        ),
                      )}
                    </div>
                  ) : null}
                  <div className="rounded-3xl rounded-br-lg bg-brand-600 px-4 py-2.5 whitespace-pre-wrap text-white shadow-[0_6px_20px_-10px_rgb(102_56_245/0.7)]">{m.content}</div>
                </div>
              </motion.div>
            ) : (
              <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
                <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-brand-gradient shadow-sm">
                  <LogoMark size={20} className="[&_*]:fill-white" />
                </div>
                <div className="min-w-0 flex-1">
                  {m.pending && !m.content ? (
                    <div className="flex items-center gap-1.5 py-3" aria-label="Lumi está pensando">
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="size-2 animate-bounce rounded-full bg-brand-400" style={{ animationDelay: `${i * 0.15}s` }} />
                      ))}
                    </div>
                  ) : (
                    <Markdown
                      renderFence={(lang, code) =>
                        lang === "quiz" ? (
                          <TutorQuiz
                            code={code}
                            streaming={!!m.pending}
                            answered={m.meta?.quizAnswered}
                            disabled={m.pending || m.id.startsWith("tmp")}
                            onAnswer={(key, choice, correct, concept, q) => answerQuiz(m.id, key, choice, correct, concept, q)}
                          />
                        ) : null
                      }
                    >
                      {m.content}
                    </Markdown>
                  )}
                  {m.meta?.error && (
                    <Notice tone="danger" icon={<AlertTriangle className="size-4" />} className="mt-2" action={m === lastAssistant ? <Button size="sm" variant="secondary" onClick={() => send("", { regenerate: true })}>Reintentar</Button> : undefined}>
                      {m.meta.error}
                    </Notice>
                  )}
                  {!m.pending && m.content && (
                    <div className="mt-2 flex items-center gap-0.5 text-fg-subtle">
                      <button className="rounded-lg p-1.5 hover:bg-surface-2 hover:text-fg" aria-label="Copiar" onClick={() => { navigator.clipboard.writeText(m.content); toast.success("Copiado"); }}>
                        <Copy className="size-4" />
                      </button>
                      <button className="rounded-lg p-1.5 hover:bg-surface-2 hover:text-fg" aria-label="Escuchar" onClick={() => listen(m)}>
                        <Volume2 className="size-4" />
                      </button>
                      {m === lastAssistant && aiReady && (
                        <button className="rounded-lg p-1.5 hover:bg-surface-2 hover:text-fg" aria-label="Regenerar" onClick={() => send("", { regenerate: true })}>
                          <RefreshCw className="size-4" />
                        </button>
                      )}
                      {m.meta?.engine === "local" && <span className="ml-2 text-xs">⚙️ Búsqueda en tus apuntes (sin IA)</span>}
                    </div>
                  )}
                </div>
              </motion.div>
            ),
          )}

          {lastAssistant && !streaming && aiReady && messages[messages.length - 1]?.role === "assistant" && (
            <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pl-11">
              {FOLLOW_UPS.map((f) => (
                <button key={f.label} onClick={() => send(f.text)} className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-semibold transition-colors hover:border-brand-300 hover:bg-brand-50 dark:hover:bg-brand-500/10">
                  {f.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="safe-bottom border-t border-line bg-bg/90 px-3 pt-3 pb-3 backdrop-blur-xl sm:px-5">
        <form
          className="mx-auto max-w-3xl"
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
        >
          <AnimatePresence>
            {images.length > 0 && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mb-2 flex gap-2">
                {images.map((img, i) => (
                  <div key={i} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.preview} alt="" className="size-16 rounded-xl border border-line object-cover" />
                    <button type="button" onClick={() => setImages((x) => x.filter((_, k) => k !== i))} className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-ink-900 text-white" aria-label="Quitar imagen">
                      <X className="size-3" />
                    </button>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="flex items-end gap-2 rounded-3xl border border-line bg-surface p-2 shadow-card transition-shadow focus-within:border-brand-300 focus-within:shadow-pop">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={images.length >= 3 || !aiReady}
              className="grid size-10 shrink-0 place-items-center rounded-2xl text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-40"
              aria-label="Adjuntar foto de un ejercicio"
              title="Adjuntar foto (p. ej. de un ejercicio)"
            >
              <ImagePlus className="size-5" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const img = await fileToImage(f);
                  setImages((x) => [...x, img].slice(0, 3));
                } catch {
                  toast.error("No se pudo leer la imagen.");
                }
              }}
            />
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = Math.min(200, e.target.scrollHeight) + "px";
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              placeholder={docs.length ? "Pregunta lo que quieras sobre tus apuntes…" : "Pregunta lo que quieras…"}
              className="max-h-[200px] min-h-10 flex-1 resize-none bg-transparent px-1 py-2 text-[0.98rem] outline-none placeholder:text-fg-subtle"
              aria-label="Mensaje para el tutor"
            />
            {streaming ? (
              <Button type="button" size="icon" variant="secondary" onClick={() => abortRef.current?.abort()} aria-label="Detener">
                <Square className="size-4 fill-current" />
              </Button>
            ) : (
              <Button type="submit" size="icon" variant="gradient" disabled={!input.trim()} aria-label="Enviar">
                <ArrowUp className="size-5" />
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-center text-[0.7rem] text-fg-subtle">Lumi puede equivocarse. Contrasta lo importante con tus apuntes y tu profesor.</p>
        </form>
      </div>

      <DocsDialog open={docsOpen} onOpenChange={setDocsOpen} conversationId={conversation.id} current={docs} myDocs={myDocs} />
    </div>
  );
}

function DocsDialog({
  open,
  onOpenChange,
  conversationId,
  current,
  myDocs,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  conversationId: string;
  current: { id: string; title: string }[];
  myDocs: { id: string; title: string; subject: string }[];
}) {
  const [selected, setSelected] = React.useState<string[]>(current.map((d) => d.id));
  const [busy, setBusy] = React.useState(false);
  const all = [...current.filter((c) => !myDocs.some((d) => d.id === c.id)).map((c) => ({ ...c, subject: "" })), ...myDocs];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Apuntes de esta conversación" description="El tutor usará estos apuntes como fuente principal (máximo 5).">
        <div className="max-h-[50vh] space-y-1.5 overflow-y-auto">
          {all.length === 0 && <p className="text-sm text-fg-muted">Aún no has subido apuntes.</p>}
          {all.map((d) => {
            const on = selected.includes(d.id);
            const s = getSubject(d.subject);
            return (
              <button
                key={d.id}
                onClick={() => setSelected(on ? selected.filter((x) => x !== d.id) : [...selected, d.id].slice(0, 5))}
                className={cn("flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors", on ? "border-brand-400 bg-brand-50 dark:bg-brand-500/10" : "border-line hover:bg-surface-2")}
              >
                <span className="text-lg">{s.emoji}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{d.title}</span>
                {on && <Check className="size-4 text-brand-600" />}
              </button>
            );
          })}
        </div>
        <Button
          className="mt-4 w-full"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            const r = await setConversationDocumentsAction(conversationId, selected);
            setBusy(false);
            if ("error" in r && r.error) return toast.error(r.error);
            onOpenChange(false);
          }}
        >
          Guardar
        </Button>
      </DialogContent>
    </Dialog>
  );
}
