"use client";
import * as React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Play, Pause, SkipBack, SkipForward, Subtitles, X, Check, RotateCcw, Info } from "lucide-react";
import katex from "katex";
import { Button } from "@/components/ui/button";
import { splitSentences } from "@/components/audio/player-provider";
import { markVideoProgressAction } from "@/actions/media";
import { cn } from "@/lib/utils";
import type { VideoScene } from "@/lib/types";

const ACCENTS = ["#7a52ff", "#10b981", "#f59e0b", "#3b82f6", "#ec4899", "#14b8a6"];

function Formula({ tex }: { tex: string }) {
  const html = React.useMemo(() => {
    try {
      return katex.renderToString(tex, { displayMode: true, throwOnError: false });
    } catch {
      return tex;
    }
  }, [tex]);
  return <div className="overflow-x-auto text-2xl sm:text-4xl" dangerouslySetInnerHTML={{ __html: html }} />;
}

const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.35, delayChildren: 0.3 } } };
const item = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.45 } } };

function SceneView({ s, accent, onAnswer, answered }: { s: VideoScene; accent: string; onAnswer: (i: number) => void; answered: number | null }) {
  return (
    <motion.div variants={stagger} initial="hidden" animate="show" className="flex size-full flex-col justify-center gap-5 p-6 sm:p-12">
      {s.emoji && (
        <motion.div variants={item} className="text-5xl sm:text-6xl">
          {s.emoji}
        </motion.div>
      )}
      <motion.h2 variants={item} className={cn("font-display leading-tight font-extrabold", s.layout === "title" ? "text-3xl sm:text-5xl" : "text-2xl sm:text-4xl")}>
        {s.heading}
      </motion.h2>
      {s.body && (
        <motion.p variants={item} className={cn("max-w-3xl text-lg sm:text-2xl", s.layout === "definition" ? "rounded-3xl border-l-8 bg-white/70 p-5 dark:bg-white/5" : "text-ink-600 dark:text-ink-200")} style={s.layout === "definition" ? { borderColor: accent } : undefined}>
          {s.body}
        </motion.p>
      )}
      {s.formula && (
        <motion.div variants={item} className="rounded-3xl bg-white/80 p-5 dark:bg-white/5">
          <Formula tex={s.formula} />
        </motion.div>
      )}
      {s.bullets && (
        <ul className="space-y-3">
          {s.bullets.map((b, i) => (
            <motion.li key={i} variants={item} className="flex items-start gap-3 text-lg sm:text-2xl">
              <span className="mt-2 size-3 shrink-0 rounded-full" style={{ background: accent }} />
              {b}
            </motion.li>
          ))}
        </ul>
      )}
      {s.items && (
        <ol className="grid gap-3 sm:grid-cols-2">
          {s.items.map((it, i) => (
            <motion.li key={i} variants={item} className="flex gap-3 rounded-2xl bg-white/80 p-4 dark:bg-white/5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl font-bold text-white" style={{ background: accent }}>
                {i + 1}
              </span>
              <span>
                <span className="block font-bold sm:text-lg">{it.label}</span>
                <span className="text-sm text-ink-500 sm:text-base dark:text-ink-300">{it.detail}</span>
              </span>
            </motion.li>
          ))}
        </ol>
      )}
      {s.left && s.right && (
        <div className="grid gap-4 sm:grid-cols-2">
          {[s.left, s.right].map((col, i) => (
            <motion.div key={i} variants={item} className="rounded-3xl bg-white/80 p-5 dark:bg-white/5">
              <p className="mb-2 text-lg font-bold sm:text-2xl" style={{ color: i === 0 ? accent : "#f59e0b" }}>
                {col.title}
              </p>
              <ul className="space-y-1.5 sm:text-lg">
                {col.points.map((p, j) => (
                  <li key={j}>• {p}</li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      )}
      {s.question && (
        <motion.div variants={item} className="space-y-3">
          <p className="text-lg font-semibold sm:text-2xl">{s.question.prompt}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {s.question.options.map((o, i) => {
              const isRight = answered !== null && i === s.question!.correctIndex;
              const isWrong = answered === i && i !== s.question!.correctIndex;
              return (
                <button
                  key={i}
                  disabled={answered !== null}
                  onClick={() => onAnswer(i)}
                  className={cn(
                    "rounded-2xl border-2 bg-white/80 px-4 py-3 text-left font-semibold transition-all sm:text-lg dark:bg-white/5",
                    answered === null && "border-transparent hover:scale-[1.02]",
                    isRight && "border-mint-500 bg-mint-100",
                    isWrong && "border-coral-500 bg-coral-100",
                    answered !== null && !isRight && !isWrong && "border-transparent opacity-50",
                  )}
                >
                  {o}
                </button>
              );
            })}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

export function VideoPlayer({ video, serverVoice, backHref }: { video: { id: string; title: string; scenes: VideoScene[]; progressScene: number }; serverVoice: boolean; backHref: string }) {
  const scenes = video.scenes;
  const [idx, setIdx] = React.useState(Math.min(video.progressScene, scenes.length - 1));
  const [playing, setPlaying] = React.useState(false);
  const [subs, setSubs] = React.useState(true);
  const [sentence, setSentence] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<number, number>>({});
  const [ended, setEnded] = React.useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const gen = React.useRef(0);
  const s = scenes[idx];
  const sentences = React.useMemo(() => splitSentences(s?.narration ?? ""), [s]);
  const accent = ACCENTS[idx % ACCENTS.length];

  const stop = React.useCallback(() => {
    gen.current++;
    audioRef.current?.pause();
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }, []);

  const advance = React.useCallback(() => {
    if (scenes[idx].layout === "quiz" && answers[idx] === undefined) {
      setPlaying(false);
      return; // wait for the learner to answer
    }
    if (idx + 1 < scenes.length) {
      setIdx(idx + 1);
      void markVideoProgressAction(video.id, idx + 1, false);
    } else {
      setPlaying(false);
      setEnded(true);
      void markVideoProgressAction(video.id, idx, true);
    }
  }, [idx, scenes, answers, video.id]);

  // Narrate the current scene whenever it changes while playing.
  React.useEffect(() => {
    if (!playing || !s) return;
    const my = ++gen.current;
    setSentence(0);
    if (serverVoice) {
      const a = audioRef.current ?? new Audio();
      audioRef.current = a;
      a.src = `/api/videos/${video.id}/${idx}`;
      a.ontimeupdate = () => {
        if (my !== gen.current || !a.duration) return;
        setSentence(Math.min(sentences.length - 1, Math.floor((a.currentTime / a.duration) * sentences.length)));
      };
      a.onended = () => my === gen.current && advance();
      a.play().catch(() => setPlaying(false));
    } else {
      const voices = speechSynthesis.getVoices();
      const voice = voices.find((v) => v.lang.startsWith("es") && /natural|google|neural|premium/i.test(v.name)) ?? voices.find((v) => v.lang.startsWith("es"));
      const speak = (i: number) => {
        if (my !== gen.current) return;
        if (i >= sentences.length) return advance();
        setSentence(i);
        const u = new SpeechSynthesisUtterance(sentences[i]);
        u.lang = "es-ES";
        if (voice) u.voice = voice;
        u.rate = 1.02;
        u.onend = () => speak(i + 1);
        u.onerror = () => my === gen.current && setPlaying(false);
        speechSynthesis.speak(u);
      };
      speechSynthesis.cancel();
      speak(0);
    }
    return () => {
      gen.current++;
      audioRef.current?.pause();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, [playing, idx]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => () => stop(), [stop]);

  const go = (i: number) => {
    stop();
    setEnded(false);
    setIdx(Math.max(0, Math.min(scenes.length - 1, i)));
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-ink-950 text-white">
      <div className="flex items-center gap-3 px-4 py-3">
        <Link href={backHref} className="grid size-10 place-items-center rounded-xl hover:bg-white/10" aria-label="Cerrar">
          <X className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{video.title}</p>
          <p className="flex items-center gap-1 text-xs text-white/60">
            <Info className="size-3" /> Vídeo-lección animada generada por Lumi (escenas + narración{serverVoice ? "" : " con la voz del dispositivo"})
          </p>
        </div>
      </div>
      {/* Stage */}
      <div className="relative mx-auto flex w-full max-w-6xl flex-1 items-center px-3 sm:px-6">
        <div className="relative aspect-video max-h-full w-full overflow-hidden rounded-3xl bg-gradient-to-br from-[#fbfaff] to-[#efeaff] text-ink-900 shadow-2xl dark:from-ink-900 dark:to-ink-800 dark:text-white">
          <div className="pointer-events-none absolute -top-24 -right-24 size-80 rounded-full opacity-25 blur-3xl transition-colors duration-700" style={{ background: accent }} />
          <AnimatePresence mode="wait">
            <motion.div key={idx} className="absolute inset-0 overflow-y-auto" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.02 }} transition={{ duration: 0.4 }}>
              {ended ? (
                <div className="flex size-full flex-col items-center justify-center gap-4 p-8 text-center">
                  <div className="text-6xl">🎉</div>
                  <p className="font-display text-3xl font-extrabold">¡Lección completada!</p>
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => go(0)}>
                      <RotateCcw className="size-4" /> Ver de nuevo
                    </Button>
                    <Link href={backHref} className="inline-flex h-11 items-center rounded-2xl bg-brand-600 px-5 font-semibold text-white">
                      Volver
                    </Link>
                  </div>
                </div>
              ) : (
                <SceneView
                  s={s}
                  accent={accent}
                  answered={answers[idx] ?? null}
                  onAnswer={(i) => {
                    setAnswers((a) => ({ ...a, [idx]: i }));
                    setTimeout(() => setPlaying(true), 1600);
                  }}
                />
              )}
            </motion.div>
          </AnimatePresence>
          {subs && !ended && playing && sentences[sentence] && (
            <div className="absolute inset-x-0 bottom-4 flex justify-center px-6">
              <p className="max-w-3xl rounded-xl bg-ink-950/80 px-4 py-2 text-center text-sm text-white backdrop-blur sm:text-lg">{sentences[sentence]}</p>
            </div>
          )}
          {s?.layout === "quiz" && answers[idx] !== undefined && (
            <div className="absolute top-4 right-4 flex items-center gap-1 rounded-full bg-white px-3 py-1 text-sm font-bold text-ink-900 shadow">
              {answers[idx] === s.question?.correctIndex ? <Check className="size-4 text-mint-500" /> : <X className="size-4 text-coral-500" />}
              {answers[idx] === s.question?.correctIndex ? "¡Correcto!" : "Casi"}
            </div>
          )}
        </div>
      </div>
      {/* Controls */}
      <div className="safe-bottom mx-auto w-full max-w-6xl px-4 pt-3 pb-4">
        <div className="mb-3 flex gap-1">
          {scenes.map((_, i) => (
            <button key={i} onClick={() => go(i)} aria-label={`Escena ${i + 1}`} className={cn("h-1.5 flex-1 rounded-full transition-colors", i < idx ? "bg-white" : i === idx ? "bg-brand-400" : "bg-white/20")} />
          ))}
        </div>
        <div className="flex items-center justify-center gap-3">
          <button className="grid size-11 place-items-center rounded-full hover:bg-white/10" onClick={() => go(idx - 1)} aria-label="Escena anterior">
            <SkipBack className="size-5" />
          </button>
          <button
            className="grid size-16 place-items-center rounded-full bg-white text-ink-900 shadow-lg transition-transform active:scale-95"
            onClick={() => {
              if (ended) go(0);
              if (playing) stop();
              setPlaying(!playing);
            }}
            aria-label={playing ? "Pausar" : "Reproducir"}
          >
            {playing ? <Pause className="size-7 fill-current" /> : <Play className="ml-1 size-7 fill-current" />}
          </button>
          <button className="grid size-11 place-items-center rounded-full hover:bg-white/10" onClick={() => go(idx + 1)} aria-label="Escena siguiente">
            <SkipForward className="size-5" />
          </button>
          <button className={cn("ml-2 grid size-11 place-items-center rounded-full", subs ? "bg-white/15" : "hover:bg-white/10")} onClick={() => setSubs(!subs)} aria-label="Subtítulos">
            <Subtitles className="size-5" />
          </button>
        </div>
        <p className="mt-2 text-center text-xs text-white/50">
          Escena {idx + 1} de {scenes.length}
        </p>
      </div>
    </div>
  );
}
