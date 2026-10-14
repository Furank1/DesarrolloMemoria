import { db } from "./conexion.js";

/*
 * `npm run db:migrar`: aplica las migraciones pendientes sin levantar el
 * servidor. Vive aparte de migrar.ts porque conexion.ts importa a migrar.ts;
 * si migrar.ts importara a su vez a conexion.ts, el módulo se esperaría a sí
 * mismo y el comando quedaría colgado.
 */
const conexion = db();
const hechas = conexion.prepare("SELECT nombre FROM migracion ORDER BY nombre").all() as { nombre: string }[];
console.log(`Migraciones aplicadas: ${hechas.map((m) => m.nombre).join(", ") || "ninguna"}`);
