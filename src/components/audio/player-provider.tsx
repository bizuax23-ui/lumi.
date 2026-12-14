"use client";

import * as React from "react";

export type PlayerSegment = {
  speaker: "A" | "B";
  title?: string;
  text: string;
  audioUrl?: string | null;
};

export type PlayerTrack = {
  id: string;
  title: string;
  subtitle?: string;
  engine: "server" | "browser";
  segments: PlayerSegment[];
  startSegment?: number;
  startOffset?: number;
  href?: string;
  /** Whether to sync progress to /api/audio/:id/progress (saved tracks only). */
  persist?: boolean;
};

type PlayerState = {
  track: PlayerTrack | null;
  playing: boolean;
  buffering: boolean;
  segment: number;
  sentence: number;
  offset: number;
  segmentDuration: number;
  rate: number;
  expanded: boolean;
  error: string | null;
};

type PlayerApi = PlayerState & {
  load: (track: PlayerTrack, autoplay?: boolean) => void;
  toggle: () => void;
  play: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
  jumpTo: (segment: number) => void;
  skip: (seconds: number) => void;
  setRate: (rate: number) => void;
  setExpanded: (v: boolean) => void;
  close: () => void;
  sentences: (segment: number) => string[];
  browserVoicesAvailable: boolean;
};

const Ctx = React.createContext<PlayerApi | null>(null);

export function useAudioPlayer() {
  const ctx = React.useContext(Ctx);
  if (!ctx) throw new Error("useAudioPlayer must be used inside <AudioPlayerProvider>");
  return ctx;
}

/** Split narration into short sentences: makes Web Speech reliable (long utterances get cut) and seekable. */
export function splitSentences(text: string): string[] {
  const raw = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…;:])\s+(?=[A-ZÁÉÍÓÚÑ¿¡0-9"“(])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const s of raw) {
    if (s.length <= 240) {
      out.push(s);
      continue;
    }
    // Hard-wrap very long sentences at commas.
    let buf = "";
    for (const part of s.split(/(?<=,)\s+/)) {
      if ((buf + " " + part).length > 240 && buf) {
        out.push(buf.trim());
        buf = part;
      } else buf = buf ? `${buf} ${part}` : part;
    }
    if (buf) out.push(buf.trim());
  }
  return out.length ? out : [text];
}

function pickVoices(): { a: SpeechSynthesisVoice | null; b: SpeechSynthesisVoice | null } {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return { a: null, b: null };
  const voices = window.speechSynthesis.getVoices();
  const es = voices.filter((v) => v.lang.toLowerCase().startsWith("es"));
  const pool = es.length ? es : voices;
  const score = (v: SpeechSynthesisVoice) =>
    (v.lang.toLowerCase() === "es-es" ? 3 : 0) +
    (/natural|neural|premium|enhanced|google/i.test(v.name) ? 2 : 0) +
    (v.localService ? 0 : 1);
  const sorted = [...pool].sort((x, y) => score(y) - score(x));
  const a = sorted[0] ?? null;
  const b = sorted.find((v) => v.name !== a?.name) ?? a;
  return { a, b };
}

const STORAGE_KEY = (id: string) => `lumi-audio-progress:${id}`;

export function AudioPlayerProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<PlayerState>({
    track: null,
    playing: false,
    buffering: false,
    segment: 0,
    sentence: 0,
    offset: 0,
    segmentDuration: 0,
    rate: 1,
    expanded: false,
    error: null,
  });
  const stateRef = React.useRef(state);
  stateRef.current = state;

  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const genRef = React.useRef(0);
  const lastSyncRef = React.useRef(0);
  const sentenceCache = React.useRef(new Map<string, string[]>());
  const [voicesReady, setVoicesReady] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const savedRate = Number(localStorage.getItem("lumi-audio-rate"));
    if (savedRate >= 0.5 && savedRate <= 2.5) setState((s) => ({ ...s, rate: savedRate }));
    if ("speechSynthesis" in window) {
      const update = () => setVoicesReady(window.speechSynthesis.getVoices().length > 0);
      update();
      window.speechSynthesis.addEventListener?.("voiceschanged", update);
      return () => window.speechSynthesis.removeEventListener?.("voiceschanged", update);
    }
  }, []);

  const sentences = React.useCallback((segment: number) => {
    const t = stateRef.current.track;
    if (!t || !t.segments[segment]) return [];
    const key = `${t.id}:${segment}`;
    let v = sentenceCache.current.get(key);
    if (!v) {
      v = splitSentences(t.segments[segment].text);
      sentenceCache.current.set(key, v);
    }
    return v;
  }, []);

  /* ── progress persistence ──────────────────────────────────────────────── */
  const persist = React.useCallback((force = false, completed = false) => {
    const s = stateRef.current;
    if (!s.track) return;
    const payload = {
      segment: s.segment,
      offset: s.track.engine === "server" ? s.offset : s.sentence,
      completed,
    };
    try {
      localStorage.setItem(STORAGE_KEY(s.track.id), JSON.stringify(payload));
    } catch {}
    const now = Date.now();
    if (!s.track.persist || (!force && now - lastSyncRef.current < 10_000)) return;
    lastSyncRef.current = now;
    void fetch(`/api/audio/${s.track.id}/progress`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  }, []);

  /* ── browser (Web Speech) engine ───────────────────────────────────────── */
  const speakFrom = React.useCallback(
    (segment: number, sentence: number) => {
      const s = stateRef.current;
      const t = s.track;
      if (!t || typeof window === "undefined" || !("speechSynthesis" in window)) {
        setState((p) => ({ ...p, playing: false, error: "Tu navegador no permite síntesis de voz." }));
        return;
      }
      const synth = window.speechSynthesis;
      const myGen = ++genRef.current;
      synth.cancel();
      const list = sentences(segment);
      if (!list[sentence]) return;
      const u = new SpeechSynthesisUtterance(list[sentence]);
      const voices = pickVoices();
      const voice = t.segments[segment].speaker === "B" ? voices.b : voices.a;
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? "es-ES";
      u.rate = s.rate;
      u.pitch = t.segments[segment].speaker === "B" ? 0.92 : 1.04;
      u.onend = () => {
        if (genRef.current !== myGen) return;
        const cur = stateRef.current;
        const sl = sentences(segment);
        if (sentence + 1 < sl.length) {
          setState((p) => ({ ...p, sentence: sentence + 1 }));
          speakFrom(segment, sentence + 1);
        } else if (segment + 1 < (cur.track?.segments.length ?? 0)) {
          setState((p) => ({ ...p, segment: segment + 1, sentence: 0 }));
          speakFrom(segment + 1, 0);
        } else {
          setState((p) => ({ ...p, playing: false, segment: 0, sentence: 0 }));
          persist(true, true);
        }
        persist();
      };
      u.onerror = (e) => {
        if (genRef.current !== myGen || e.error === "interrupted" || e.error === "canceled") return;
        setState((p) => ({ ...p, playing: false, error: "No se pudo reproducir la voz del navegador." }));
      };
      setState((p) => ({ ...p, segment, sentence, playing: true, error: null }));
      synth.speak(u);
    },
    [persist, sentences],
  );

  /* ── server (HTMLAudio) engine ─────────────────────────────────────────── */
  const getAudio = React.useCallback(() => {
    if (!audioRef.current) {
      const a = new Audio();
      a.preload = "auto";
      audioRef.current = a;
    }
    return audioRef.current;
  }, []);

  const playServer = React.useCallback(
    (segment: number, offset: number) => {
      const t = stateRef.current.track;
      if (!t) return;
      const seg = t.segments[segment];
      if (!seg?.audioUrl) return;
      const a = getAudio();
      const myGen = ++genRef.current;
      if (!a.src.endsWith(seg.audioUrl)) a.src = seg.audioUrl;
      a.playbackRate = stateRef.current.rate;
      const start = () => {
        if (genRef.current !== myGen) return;
        if (offset > 0 && Number.isFinite(a.duration)) a.currentTime = Math.min(offset, a.duration - 0.5);
        a.play().catch((err) => {
          if (genRef.current === myGen)
            setState((p) => ({ ...p, playing: false, buffering: false, error: err?.name === "NotAllowedError" ? null : "No se pudo cargar el audio." }));
        });
      };
      if (a.readyState >= 1) start();
      else a.addEventListener("loadedmetadata", start, { once: true });
      setState((p) => ({ ...p, segment, offset, playing: true, buffering: true, error: null }));
      // Warm the next segment (generated and cached on the server on first request).
      const nextSeg = t.segments[segment + 1];
      if (nextSeg?.audioUrl) void fetch(nextSeg.audioUrl, { method: "GET", priority: "low" } as RequestInit).catch(() => {});
    },
    [getAudio],
  );

  React.useEffect(() => {
    const a = getAudio();
    const onTime = () => {
      setState((p) => ({ ...p, offset: a.currentTime, segmentDuration: Number.isFinite(a.duration) ? a.duration : 0 }));
      persist();
    };
    const onPlaying = () => setState((p) => ({ ...p, buffering: false }));
    const onWaiting = () => setState((p) => ({ ...p, buffering: true }));
    const onEnded = () => {
      const s = stateRef.current;
      if (!s.track || s.track.engine !== "server") return;
      if (s.segment + 1 < s.track.segments.length) playServer(s.segment + 1, 0);
      else {
        setState((p) => ({ ...p, playing: false, segment: 0, offset: 0 }));
        persist(true, true);
      }
    };
    const onError = () => {
      if (stateRef.current.track?.engine === "server")
        setState((p) => ({ ...p, playing: false, buffering: false, error: "No se pudo generar o cargar el audio de este fragmento." }));
    };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("playing", onPlaying);
    a.addEventListener("waiting", onWaiting);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);
    return () => {
      a.removeEventListener("timeupdate", onTime);
      a.removeEventListener("playing", onPlaying);
      a.removeEventListener("waiting", onWaiting);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onError);
    };
  }, [getAudio, persist, playServer]);

  /* ── public API ────────────────────────────────────────────────────────── */
  const pause = React.useCallback(() => {
    const s = stateRef.current;
    genRef.current++;
    if (s.track?.engine === "server") audioRef.current?.pause();
    else if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    setState((p) => ({ ...p, playing: false, buffering: false }));
    persist(true);
  }, [persist]);

  const playAt = React.useCallback(
    (segment: number, pos: number) => {
      const s = stateRef.current;
      if (!s.track) return;
      if (s.track.engine === "server") playServer(segment, pos);
      else speakFrom(segment, pos);
    },
    [playServer, speakFrom],
  );

  const play = React.useCallback(() => {
    const s = stateRef.current;
    if (!s.track) return;
    playAt(s.segment, s.track.engine === "server" ? s.offset : s.sentence);
  }, [playAt]);

  const load = React.useCallback(
    (track: PlayerTrack, autoplay = true) => {
      genRef.current++;
      audioRef.current?.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
      sentenceCache.current.clear();
      let segment = track.startSegment ?? 0;
      let pos = track.startOffset ?? 0;
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY(track.id)) ?? "null");
        if (saved && !saved.completed && typeof saved.segment === "number" && track.startSegment === undefined) {
          segment = saved.segment;
          pos = saved.offset ?? 0;
        }
      } catch {}
      segment = Math.min(Math.max(0, segment), Math.max(0, track.segments.length - 1));
      const next: PlayerState = {
        ...stateRef.current,
        track,
        segment,
        sentence: track.engine === "browser" ? Math.floor(pos) : 0,
        offset: track.engine === "server" ? pos : 0,
        playing: false,
        buffering: false,
        error: null,
      };
      stateRef.current = next;
      setState(next);
      if (autoplay) playAt(segment, track.engine === "server" ? pos : Math.floor(pos));
    },
    [playAt],
  );

  const toggle = React.useCallback(() => (stateRef.current.playing ? pause() : play()), [pause, play]);

  const jumpTo = React.useCallback(
    (segment: number) => {
      const t = stateRef.current.track;
      if (!t) return;
      const seg = Math.min(Math.max(0, segment), t.segments.length - 1);
      setState((p) => ({ ...p, segment: seg, sentence: 0, offset: 0 }));
      stateRef.current = { ...stateRef.current, segment: seg, sentence: 0, offset: 0 };
      playAt(seg, 0);
    },
    [playAt],
  );

  const next = React.useCallback(() => jumpTo(stateRef.current.segment + 1), [jumpTo]);
  const prev = React.useCallback(() => {
    const s = stateRef.current;
    if (s.track?.engine === "server" && s.offset > 3) return playAt(s.segment, 0);
    jumpTo(s.segment - 1);
  }, [jumpTo, playAt]);

  const skip = React.useCallback(
    (seconds: number) => {
      const s = stateRef.current;
      if (!s.track) return;
      if (s.track.engine === "server") {
        const a = getAudio();
        a.currentTime = Math.max(0, Math.min((a.duration || 0) - 0.2, a.currentTime + seconds));
        return;
      }
      // Browser engine: move by sentences (~5s each).
      const list = sentences(s.segment);
      const delta = Math.round(seconds / 5) || (seconds > 0 ? 1 : -1);
      let seg = s.segment;
      let sent = s.sentence + delta;
      if (sent < 0) {
        seg = Math.max(0, seg - 1);
        sent = 0;
      } else if (sent >= list.length) {
        if (seg + 1 < s.track.segments.length) {
          seg += 1;
          sent = 0;
        } else sent = list.length - 1;
      }
      if (s.playing) speakFrom(seg, sent);
      else setState((p) => ({ ...p, segment: seg, sentence: sent }));
    },
    [getAudio, sentences, speakFrom],
  );

  const setRate = React.useCallback(
    (rate: number) => {
      localStorage.setItem("lumi-audio-rate", String(rate));
      setState((p) => ({ ...p, rate }));
      stateRef.current = { ...stateRef.current, rate };
      const s = stateRef.current;
      if (s.track?.engine === "server" && audioRef.current) audioRef.current.playbackRate = rate;
      else if (s.playing) speakFrom(s.segment, s.sentence);
    },
    [speakFrom],
  );

  const close = React.useCallback(() => {
    pause();
    setState((p) => ({ ...p, track: null, expanded: false }));
  }, [pause]);

  const setExpanded = React.useCallback((v: boolean) => setState((p) => ({ ...p, expanded: v })), []);

  /* ── Media Session (lock screen / headphones controls) ─────────────────── */
  React.useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator) || !state.track) return;
    const seg = state.track.segments[state.segment];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: seg?.title ? `${state.track.title} · ${seg.title}` : state.track.title,
      artist: "Lumi",
      album: state.track.subtitle ?? "Audio-clases",
    });
    navigator.mediaSession.playbackState = state.playing ? "playing" : "paused";
    const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
      ["play", () => play()],
      ["pause", () => pause()],
      ["nexttrack", () => next()],
      ["previoustrack", () => prev()],
      ["seekforward", () => skip(15)],
      ["seekbackward", () => skip(-15)],
    ];
    for (const [action, h] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, h);
      } catch {}
    }
  }, [state.track, state.segment, state.playing, play, pause, next, prev, skip]);

  React.useEffect(() => {
    const onHide = () => persist(true);
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
  }, [persist]);

  const api: PlayerApi = {
    ...state,
    load,
    toggle,
    play,
    pause,
    next,
    prev,
    jumpTo,
    skip,
    setRate,
    setExpanded,
    close,
    sentences,
    browserVoicesAvailable: voicesReady,
  };

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
