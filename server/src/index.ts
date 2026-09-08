import { crearApp } from "./app.js";
import { config } from "./config.js";
import { db } from "./db/conexion.js";
import { asegurarDocente } from "./db/semilla.js";

const conexion = db();
const docente = asegurarDocente(conexion);
if (docente === "creado") {
  console.log(`Cuenta de docente creada: ${config.docente.correo}`);
}

crearApp().listen(config.puerto, () => {
  console.log(`API escuchando en http://localhost:${config.puerto}`);
});
