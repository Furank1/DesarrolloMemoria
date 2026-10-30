import bcrypt from "bcrypt";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { ProveedorIA } from "@der/shared";
import { config, leerClaveMaestra } from "../config.js";
import { cifrar, contextoClave, descifrar } from "../ia/cifrado.js";
import { db } from "./conexion.js";
import { SUFIJO_ENTRANTE } from "./entrante.js";

/*
 * `npm run db:exportar -w server`: copia la base en uso (DB_RUTA) a un solo
 * archivo listo para subirlo a un despliegue, donde se adopta en el siguiente
 * arranque (ver entrante.ts y la sección Despliegue del README).
 *
 * Las claves de IA están cifradas con la clave maestra de este equipo, que en
 * desarrollo es una clave pública del repositorio. La copia las vuelve a
 * cifrar con la clave maestra del despliegue (IA_CLAVE_MAESTRA_DESTINO), que
 * nunca se escribe en el repositorio. Con --sin-claves, en cambio, se quitan
 * y cada usuario vuelve a registrar la suya.
 */

const { values: opciones } = parseArgs({
  options: {
    salida: { type: "string" },
    "sin-claves": { type: "boolean", default: false },
  },
});

/** Contraseñas que aparecen en el repositorio (cuentas de ejemplo, de verificación y de prueba). */
const CONTRASENAS_PUBLICAS = ["Marfil-Arcilla-2026", "Pizarra-Docente-2026", "CambiarEsta123", "Docente123", "Segura123", "Segura456"];

const salida = path.resolve(opciones.salida ?? path.join(path.dirname(config.dbRuta), "despliegue", path.basename(config.dbRuta) + SUFIJO_ENTRANTE));
const sinClaves = opciones["sin-claves"];
const destino = sinClaves ? null : process.env.IA_CLAVE_MAESTRA_DESTINO;

const origen = db();
const conClave = origen.prepare("SELECT COUNT(*) AS n FROM usuario WHERE ia_clave_cifrada IS NOT NULL").get() as { n: number };
if (conClave.n > 0 && !sinClaves && !destino) {
  console.error(
    `Hay ${conClave.n} clave(s) de IA guardadas. Define IA_CLAVE_MAESTRA_DESTINO con la clave maestra del despliegue para volver a cifrarlas, o usa --sin-claves para quitarlas.`,
  );
  process.exit(1);
}
const claveDestino = destino ? leerClaveMaestra(destino) : null;
if (claveDestino && config.iaClaveMaestra?.equals(claveDestino)) {
  console.error("IA_CLAVE_MAESTRA_DESTINO es la misma clave de este equipo. Genera una nueva para el despliegue.");
  process.exit(1);
}

fs.mkdirSync(path.dirname(salida), { recursive: true });
fs.rmSync(salida, { force: true });
// La copia en caliente de SQLite incluye lo que aún está en el WAL y es consistente aunque el servidor esté corriendo.
await origen.backup(salida);

const copia = new Database(salida);
copia.pragma("journal_mode = DELETE");

interface FilaClave {
  id: number;
  ia_proveedor: string | null;
  ia_clave_cifrada: string;
}
let recifradas = 0;
let quitadas = 0;
const quitar = copia.prepare(
  "UPDATE usuario SET ia_proveedor = NULL, ia_modelo = NULL, ia_clave_cifrada = NULL, ia_clave_sufijo = NULL, ia_modelo_imagenes = NULL, ia_verificado_en = NULL WHERE id = ?",
);
const reemplazar = copia.prepare("UPDATE usuario SET ia_clave_cifrada = ? WHERE id = ?");
copia.transaction(() => {
  for (const fila of copia.prepare("SELECT id, ia_proveedor, ia_clave_cifrada FROM usuario WHERE ia_clave_cifrada IS NOT NULL").all() as FilaClave[]) {
    const proveedor = ProveedorIA.safeParse(fila.ia_proveedor);
    if (!claveDestino || !proveedor.success || !config.iaClaveMaestra) {
      quitar.run(fila.id);
      quitadas++;
      continue;
    }
    const contexto = contextoClave(fila.id, proveedor.data);
    try {
      reemplazar.run(cifrar(descifrar(fila.ia_clave_cifrada, contexto, config.iaClaveMaestra), contexto, claveDestino), fila.id);
      recifradas++;
    } catch {
      // Ya era ilegible aquí: en el despliegue también lo sería.
      quitar.run(fila.id);
      quitadas++;
    }
  }
})();
copia.exec("VACUUM");

const usuarios = copia.prepare("SELECT correo, rol, contrasena_hash FROM usuario").all() as { correo: string; rol: string; contrasena_hash: string }[];
const expuestas = usuarios.filter((u) => CONTRASENAS_PUBLICAS.some((c) => bcrypt.compareSync(c, u.contrasena_hash)));
const docente = usuarios.find((u) => u.rol === "docente");
const n = (tabla: string) => (copia.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).get() as { n: number }).n;
const resumen = `${usuarios.length} cuentas, ${n("ejercicio")} ejercicios, ${n("grupo")} grupos, ${n("diagrama")} diagramas, ${n("retroalimentacion")} retroalimentaciones.`;
copia.close();
origen.close();

console.log(`Copia lista: ${salida} (${(fs.statSync(salida).size / 1024).toFixed(0)} KB)`);
console.log(`  ${resumen}`);
console.log(`  Claves de IA: ${recifradas} cifradas de nuevo para el despliegue, ${quitadas} quitadas.`);
if (docente) console.log(`  La cuenta de docente es ${docente.correo}, con su contraseña actual: DOCENTE_* del despliegue no la reemplaza.`);
for (const u of expuestas) console.warn(`  [aviso] ${u.correo} usa una contraseña que está en el repositorio. Cámbiala antes de publicar la plataforma.`);
