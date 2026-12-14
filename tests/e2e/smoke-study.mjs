// Smoke test of the core study loop without AI keys:
// signup → onboarding → paste notes → local analysis → workspace tabs → tutor (local search) → local flashcards → study.
// Usage: node tests/e2e/smoke-study.mjs [baseUrl] [shotsDir]
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:3000";
const shots = process.argv[3];
const email = `study${Date.now()}@example.com`;
const NOTES = `La célula es la unidad básica de la vida. Todos los seres vivos están formados por células.

Tipos de células
Existen dos grandes tipos de células: las procariotas y las eucariotas. Las células procariotas no tienen núcleo definido; su material genético está disperso en el citoplasma. Las bacterias son células procariotas.
Las células eucariotas tienen un núcleo rodeado por una membrana nuclear. Los animales, las plantas y los hongos están formados por células eucariotas.

Orgánulos
La mitocondria es el orgánulo encargado de la respiración celular, en el que se obtiene energía en forma de ATP a partir de la glucosa.
El cloroplasto es el orgánulo donde se realiza la fotosíntesis. Solo aparece en las células vegetales.
Los ribosomas se definen como los orgánulos responsables de la síntesis de proteínas.
La membrana plasmática es una capa que rodea la célula y controla qué sustancias entran y salen.

Diferencias entre célula animal y vegetal
La célula vegetal tiene pared celular de celulosa, cloroplastos y una vacuola grande. La célula animal no tiene pared celular y sus vacuolas son pequeñas. Por ejemplo, las células de la hoja de una planta tienen muchos cloroplastos para captar la luz del sol.`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error" && !/favicon|caret-color|Failed to load resource: the server responded with a status of 503/.test(m.text())) errors.push(m.text());
});
const shot = async (name) => shots && page.screenshot({ path: `${shots}/${name}.png` });
const step = (s) => console.log("✓", s);

await page.goto(base + "/registro");
await page.fill("#name", "Lucía Martín");
await page.fill("#email", email);
await page.fill("#password", "estudio2024");
await page.check('input[name="terms"]');
await page.click('button[type="submit"]');
await page.waitForURL("**/bienvenida", { timeout: 30000 });
await page.click("text=Bachillerato");
await page.click("text=Continuar");
await page.click("text=Biología");
await page.click("text=Continuar");
await page.click("text=Con ejemplos");
await page.click("text=¡Empezar a aprender!");
await page.waitForURL("**/inicio", { timeout: 30000 });
step("signup + onboarding");

await page.goto(base + "/apuntes/nuevo");
await page.click("text=Pegar texto");
await page.fill("textarea[placeholder^=\"Pega aquí\"]", NOTES);
await page.fill("#doc-title", "Tema 3 · La célula");
const bio = page.locator("button[aria-pressed]:has-text('Biología')");
if ((await bio.getAttribute("aria-pressed")) !== "true") await bio.click();
await shot("upload-filled");
await page.click("text=Subir y analizar");
await page.waitForURL(/\/apuntes\/[0-9a-f-]{36}$/, { timeout: 60000 });
const docUrl = page.url();
const docId = docUrl.split("/").pop();
await page.waitForSelector("text=La célula", { timeout: 30000 });
await shot("workspace");
step("upload + local analysis → workspace " + docId);

for (const tab of ["Conceptos", "Esquema", "Texto"]) {
  const t = page.getByRole("tab", { name: new RegExp(tab) });
  if (await t.count()) {
    await t.first().click();
    await page.waitForTimeout(400);
  }
}
step("workspace tabs");

await page.goto(`${base}/tutor/nuevo?doc=${docId}&q=${encodeURIComponent("¿Qué es la mitocondria?")}`);
await page.waitForURL(/\/tutor\/[0-9a-f-]{36}/, { timeout: 30000 });
await page.waitForSelector("text=mitocondria", { timeout: 30000 });
await page.waitForSelector("text=Búsqueda en tus apuntes", { timeout: 30000 });
await shot("tutor");
step("tutor conversation (local fragments, honestly labeled)");

await page.goto(base + "/tutor");
await page.waitForSelector("text=Conversaciones recientes");
// Library: seeded sample notes (if SEED_TOKEN was used) are searchable
await page.goto(base + "/biblioteca?q=mitocondria");
await page.waitForTimeout(500);
await shot("tutor-home");
step("tutor home");

await page.goto(docUrl);
const fc = page.getByRole("tab", { name: /Flashcards/ });
await fc.first().click();
const localDeck = page.locator("button:has-text('sin IA'), button:has-text('Crear mazo')").first();
if (await localDeck.count()) {
  await localDeck.click();
  await page.waitForTimeout(2500);
  step("deck from notes requested");
}

await page.goto(base + "/repaso");
await shot("repaso");
step("repaso page");

// Planner: exam with automatic spaced plan
await page.goto(base + "/planificador");
await page.click("text=Nuevo examen");
await page.fill("input[placeholder^='Ej.: Examen']", "Examen de Biología · Tema 3");
const inTen = new Date(Date.now() + 10 * 86400_000);
const pad = (n) => String(n).padStart(2, "0");
await page.fill("input[type=datetime-local]", `${inTen.getFullYear()}-${pad(inTen.getMonth() + 1)}-${pad(inTen.getDate())}T09:00`);
await page.click("button:has-text('Guardar')");
await page.waitForSelector("text=sesiones de estudio antes del examen", { timeout: 20000 });
await shot("planner");
step("planner exam + auto plan");

await page.goto(base + "/inicio");
await page.waitForSelector("text=Continuar aprendiendo", { timeout: 20000 });
await page.waitForSelector("text=Próximamente");
await shot("home");
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(base + "/inicio");
await page.waitForSelector("text=Continuar aprendiendo", { timeout: 20000 });
await shot("home-mobile");
await page.setViewportSize({ width: 1280, height: 860 });
step("home");

await page.goto(base + "/progreso");
await page.waitForSelector("text=Constancia");
await shot("progreso");
await page.goto(base + "/herramientas");
await page.waitForSelector("text=Videolecciones");
await shot("herramientas");
await page.goto(base + "/ajustes");
await page.waitForSelector("text=Integraciones");
await shot("ajustes");
const exp = await page.request.get(base + "/api/me/export");
if (!exp.ok() || !(await exp.json()).documents?.length) errors.push("export failed");
step("progreso, herramientas, ajustes, export");

for (const path of ["/apuntes", "/biblioteca", "/escuchar", "/herramientas/tests", "/herramientas/tests?preset=exercises", "/buscar?q=celula", "/perfil"]) {
  const r = await page.goto(base + path);
  if (!r || r.status() >= 400) errors.push(`${path} → ${r?.status()}`);
}
step("other pages");

console.log(JSON.stringify({ email, errors }, null, 1));
await browser.close();
process.exit(errors.length ? 1 : 0);
