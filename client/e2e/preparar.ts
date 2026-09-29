import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

/** Carga los datos de ejemplo en la instancia de verificación antes de las capturas (idempotente). */
export default function preparar() {
  const script = fileURLToPath(new URL("../../scripts/sembrar-verificacion.mjs", import.meta.url));
  execFileSync(process.execPath, [script], { stdio: "inherit" });
}
