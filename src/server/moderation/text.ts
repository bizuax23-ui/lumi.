/* Lightweight local text moderation. Pure (unit-tested). The AI review adds nuance when configured. */
import { normalizeText } from "@/lib/utils";

// Severe terms that are never acceptable in a study community (kept short and explicit on purpose).
const BLOCK = [
  "hijo de puta", "hija de puta", "maricon", "subnormal de mierda", "puta madre te", "te voy a matar", "vete a matarte", "suicidate",
  "porno", "pornografia", "xxx", "nudes", "sexo explicito",
];
const SOFT = ["gilipollas", "imbecil", "idiota", "subnormal", "mierda", "puta", "cabron", "zorra", "estupido"];

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]{2,}/;
const PHONE = /(?:\+34[\s-]?)?(?<!\d)[6-9]\d{2}[\s-]?\d{3}[\s-]?\d{3}(?!\d)/;
const DNI = /(?<![\w])\d{8}[\s-]?[A-HJ-NP-TV-Z](?![\w])/i;
const LINK_RE = /https?:\/\/\S+/g;
const MAX_LINKS = 4;

export function checkText(text: string): { block: boolean; reasons: string[] } {
  const t = ` ${normalizeText(text).replace(/[^\p{L}\p{N}@.+\- ]/gu, " ").replace(/\s+/g, " ")} `;
  const reasons: string[] = [];
  let block = false;
  for (const w of BLOCK)
    if (t.includes(` ${w} `) || t.includes(` ${w}`)) {
      block = true;
      reasons.push("contiene lenguaje ofensivo o contenido inapropiado");
      break;
    }
  if (!block && SOFT.some((w) => t.includes(` ${w} `))) reasons.push("posible lenguaje ofensivo");
  if (EMAIL.test(text) || PHONE.test(text) || DNI.test(text)) reasons.push("puede contener datos personales (email, teléfono o DNI)");
  if ((text.match(LINK_RE) ?? []).length >= MAX_LINKS) reasons.push("demasiados enlaces (posible spam)");
  return { block, reasons };
}
