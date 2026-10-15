// Instancia de verificación: base de datos en memoria y una cuenta de docente
// de prueba, para revisar todas las vistas sin tocar la base de desarrollo ni
// las credenciales reales de server/.env. Cliente en 5175, servidor en 3002.
// dotenv no sobrescribe variables ya definidas, así que estas ganan sobre .env.
// Los datos se pierden al detenerla (o cuando el servidor se reinicia).
//
// Con --volumen usa en cambio server/data/volumen.db, que persiste, y la
// llena la primera vez con un semestre de datos (npm run db:volumen -w server):
// 72 estudiantes, rutas, soluciones y retroalimentaciones. Para empezar de
// cero, se borra ese archivo.
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const volumen = process.argv.includes("--volumen");
const env = {
  ...process.env,
  PUERTO: "3002",
  ORIGEN_CLIENTE: "http://localhost:5175",
  DB_RUTA: volumen ? "./data/volumen.db" : ":memory:",
  DOCENTE_NOMBRE: "Renata Docente",
  DOCENTE_CORREO: "docente.prueba@local.test",
  DOCENTE_CONTRASENA: "Pizarra-Docente-2026",
  PUERTO_CLIENTE: "5175",
  API_DESTINO: "http://localhost:3002",
};
if (volumen) {
  const siembra = spawnSync("npm", ["run", "db:volumen", "-w", "server"], { cwd: raiz, env, stdio: "inherit", shell: true });
  if (siembra.status !== 0) process.exit(siembra.status ?? 1);
}
const hijo = spawn("npm", ["run", "dev"], { cwd: raiz, env, stdio: "inherit", shell: true });
hijo.on("exit", (codigo) => process.exit(codigo ?? 0));
