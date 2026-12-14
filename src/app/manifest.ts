import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lumi · Aprende con tus apuntes",
    short_name: "Lumi",
    description: "Tutor IA, resúmenes, flashcards, tests y clases en audio a partir de tus apuntes.",
    lang: "es",
    start_url: "/inicio",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#f6f4ff",
    theme_color: "#6638F5",
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Tutor IA", url: "/tutor", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Repasar", url: "/repaso/todo/estudiar", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Subir apuntes", url: "/apuntes/nuevo", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
