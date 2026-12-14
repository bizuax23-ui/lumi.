export type Subject = {
  slug: string;
  name: string;
  emoji: string;
  color: string; // main accent (hex)
  soft: string; // soft background (hex)
};

export const SUBJECTS: Subject[] = [
  { slug: "matematicas", name: "Matemáticas", emoji: "📐", color: "#3B82F6", soft: "#E3EEFF" },
  { slug: "lengua", name: "Lengua y Literatura", emoji: "📖", color: "#F97316", soft: "#FFEBDD" },
  { slug: "ingles", name: "Inglés", emoji: "🇬🇧", color: "#EF4444", soft: "#FFE3E3" },
  { slug: "biologia", name: "Biología", emoji: "🧬", color: "#10B981", soft: "#D9F7EC" },
  { slug: "fisica", name: "Física", emoji: "🪐", color: "#6366F1", soft: "#E6E7FF" },
  { slug: "quimica", name: "Química", emoji: "⚗️", color: "#14B8A6", soft: "#D6F5F1" },
  { slug: "historia", name: "Historia", emoji: "🏛️", color: "#B45309", soft: "#F8EBDC" },
  { slug: "geografia", name: "Geografía", emoji: "🌍", color: "#0EA5E9", soft: "#DAF1FC" },
  { slug: "filosofia", name: "Filosofía", emoji: "🦉", color: "#8B5CF6", soft: "#EEE6FF" },
  { slug: "economia", name: "Economía", emoji: "📈", color: "#22C55E", soft: "#DFF8E7" },
  { slug: "informatica", name: "Informática", emoji: "💻", color: "#0F766E", soft: "#D5F0EC" },
  { slug: "tecnologia", name: "Tecnología", emoji: "⚙️", color: "#64748B", soft: "#E7ECF2" },
  { slug: "frances", name: "Francés", emoji: "🇫🇷", color: "#2563EB", soft: "#E0EAFF" },
  { slug: "aleman", name: "Alemán", emoji: "🇩🇪", color: "#CA8A04", soft: "#FBF1D3" },
  { slug: "arte", name: "Arte y Dibujo", emoji: "🎨", color: "#EC4899", soft: "#FDE2F0" },
  { slug: "musica", name: "Música", emoji: "🎵", color: "#D946EF", soft: "#F9E1FC" },
  { slug: "latin", name: "Latín y Griego", emoji: "🏺", color: "#A16207", soft: "#F6EBD6" },
  { slug: "derecho", name: "Derecho", emoji: "⚖️", color: "#475569", soft: "#E5E9EF" },
  { slug: "medicina", name: "Medicina y Salud", emoji: "🩺", color: "#DC2626", soft: "#FDE1E1" },
  { slug: "otros", name: "Otros", emoji: "✨", color: "#7A52FF", soft: "#EBE5FF" },
];

const BY_SLUG = new Map(SUBJECTS.map((s) => [s.slug, s]));

export function getSubject(slug: string | null | undefined): Subject {
  return (slug && BY_SLUG.get(slug)) || BY_SLUG.get("otros")!;
}

export function isSubject(slug: string): boolean {
  return BY_SLUG.has(slug);
}

export const LEVELS = [
  { slug: "primaria", name: "Primaria" },
  { slug: "eso", name: "ESO / Secundaria" },
  { slug: "bachillerato", name: "Bachillerato" },
  { slug: "fp", name: "Formación Profesional" },
  { slug: "universidad", name: "Universidad" },
  { slug: "oposiciones", name: "Oposiciones" },
  { slug: "adultos", name: "Aprendizaje adulto" },
] as const;

export type LevelSlug = (typeof LEVELS)[number]["slug"];

export function getLevelName(slug: string | null | undefined): string {
  return LEVELS.find((l) => l.slug === slug)?.name ?? "Todos los niveles";
}

export function isLevel(slug: string): slug is LevelSlug {
  return LEVELS.some((l) => l.slug === slug);
}
