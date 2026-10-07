// Levanta la copia con puertos propios (cliente 5174, servidor 3001) para
// poder compararla lado a lado con el prototipo original. dotenv no
// sobrescribe variables ya definidas, así que estas ganan sobre server/.env.
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const env = {
  ...process.env,
  PUERTO: "3001",
  ORIGEN_CLIENTE: "http://localhost:5174",
  PUERTO_CLIENTE: "5174",
  API_DESTINO: "http://localhost:3001",
};
const hijo = spawn("npm", ["run", "dev"], { cwd: raiz, env, stdio: "inherit", shell: true });
hijo.on("exit", (codigo) => process.exit(codigo ?? 0));
