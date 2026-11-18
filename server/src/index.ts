import { crearApp } from "./app.js";
import { config } from "./config.js";
import { db } from "./db/conexion.js";
import { asegurarDocente } from "./db/semilla.js";
import { detenerConexionUniversidad, iniciarConexionUniversidad } from "./ia/universidad/conexion.js";

const conexion = db();
const docente = asegurarDocente(conexion);
if (docente === "creado") {
  console.log(`Cuenta de docente creada: ${config.docente.correo}`);
}

crearApp().listen(config.puerto, () => {
  console.log(`API escuchando en http://localhost:${config.puerto}`);
});

if (config.universidad) {
  console.log(`[ia] modelo por defecto: ${config.universidad.modelo} en el equipo de la universidad${config.universidad.ssh ? " (túnel SSH)" : ""}`);
}
// El túnel se abre en segundo plano: si el equipo no responde, la plataforma arranca igual y reintenta.
iniciarConexionUniversidad().catch((error: Error) => console.error(`[ia] no se pudo abrir el túnel a la universidad: ${error.message}`));

for (const senal of ["SIGTERM", "SIGINT"] as const) {
  process.once(senal, () => {
    void detenerConexionUniversidad().finally(() => process.exit(0));
  });
}
