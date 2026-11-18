import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/**
 * Playwright solo espera al cliente (5175); el servidor (3002) puede tardar un
 * poco más en arrancar, así que se espera su comprobación de salud antes de sembrar.
 */
async function esperarApi(plazoMs = 60_000) {
  const limite = Date.now() + plazoMs;
  for (;;) {
    try {
      if ((await fetch("http://localhost:3002/api/salud")).ok) return;
    } catch {
      // Aún no escucha.
    }
    if (Date.now() > limite) throw new Error("La API de la instancia de verificación no respondió a tiempo.");
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Carga los datos de ejemplo en la instancia de verificación antes de las capturas (idempotente). */
export default async function preparar() {
  await esperarApi();
  const script = fileURLToPath(new URL("../../scripts/sembrar-verificacion.mjs", import.meta.url));
  execFileSync(process.execPath, [script], { stdio: "inherit" });
}
