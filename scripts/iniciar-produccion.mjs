// Arranque del despliegue (npm start): levanta el servidor en modo producción,
// que entrega la API y el cliente compilado en un mismo puerto. Antes hay que
// compilar el cliente (npm run build -w client). Con DATOS_EJEMPLO=1 carga,
// una sola vez, los datos de ejemplo de scripts/sembrar-verificacion.mjs.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const servidorDir = fileURLToPath(new URL("../server", import.meta.url));
const semilla = fileURLToPath(new URL("./sembrar-verificacion.mjs", import.meta.url));
const puerto = process.env.PUERTO ?? process.env.PORT ?? "3000";
const api = `http://127.0.0.1:${puerto}/api`;

const servidor = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
  cwd: servidorDir,
  env: { ...process.env, NODE_ENV: "production" },
  stdio: "inherit",
});
servidor.on("exit", (codigo) => process.exit(codigo ?? 1));
for (const senal of ["SIGTERM", "SIGINT"]) process.on(senal, () => servidor.kill(senal));

async function esperarServidor() {
  for (let intento = 0; intento < 120; intento++) {
    try {
      if ((await fetch(`${api}/salud`)).ok) return;
    } catch {
      // Aún no escucha.
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("El servidor no respondió a tiempo.");
}

if (process.env.DATOS_EJEMPLO === "1") {
  try {
    await esperarServidor();
    spawn(process.execPath, [semilla], { env: { ...process.env, API: api }, stdio: "inherit" }).on("exit", (codigo) => {
      if (codigo) console.error("[aviso] No se pudieron cargar los datos de ejemplo; el servidor sigue en marcha.");
    });
  } catch (error) {
    console.error(`[aviso] ${error.message} No se cargaron los datos de ejemplo.`);
  }
}
