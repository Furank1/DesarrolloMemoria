import Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adoptarBaseEntrante } from "../src/db/entrante.js";
import { aplicarMigraciones } from "../src/db/migrar.js";

let carpeta: string;
let ruta: string;
const AHORA = new Date("2026-10-30T12:00:00.000Z");

/** Crea una base de la plataforma con un usuario de nombre dado. */
function base(archivo: string, nombre: string) {
  const d = new Database(archivo);
  aplicarMigraciones(d);
  d.prepare("INSERT INTO usuario (nombre, correo, contrasena_hash, rol) VALUES (?, ?, 'x', 'estudiante')").run(nombre, `${nombre}@u.cl`);
  d.close();
}
const nombreEn = (archivo: string) => {
  const d = new Database(archivo, { readonly: true });
  const fila = d.prepare("SELECT nombre FROM usuario").get() as { nombre: string };
  d.close();
  return fila.nombre;
};

beforeEach(() => {
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), "der-entrante-"));
  ruta = path.join(carpeta, "plataforma.db");
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(carpeta, { recursive: true, force: true });
});

describe("Despliegue: base entrante", () => {
  it("sin copia entrante no cambia nada", () => {
    base(ruta, "actual");
    expect(adoptarBaseEntrante(ruta, AHORA)).toBeNull();
    expect(nombreEn(ruta)).toBe("actual");
  });

  it("adopta la copia y deja la base anterior como respaldo", () => {
    base(ruta, "actual");
    base(`${ruta}.entrante`, "trasladada");
    const respaldo = adoptarBaseEntrante(ruta, AHORA);
    expect(respaldo).toBe(`${ruta}.anterior-2026-10-30T12-00-00-000Z`);
    expect(nombreEn(ruta)).toBe("trasladada");
    expect(nombreEn(respaldo!)).toBe("actual");
    expect(fs.existsSync(`${ruta}.entrante`)).toBe(false);
  });

  it("en un volumen vacío la copia pasa a ser la base", () => {
    base(`${ruta}.entrante`, "trasladada");
    expect(adoptarBaseEntrante(ruta, AHORA)).toBe("nueva");
    expect(nombreEn(ruta)).toBe("trasladada");
  });

  it("no adopta una copia dañada ni una base ajena, y sigue con la actual", () => {
    base(ruta, "actual");
    fs.writeFileSync(`${ruta}.entrante`, "una subida que se cortó");
    expect(adoptarBaseEntrante(ruta, AHORA)).toBeNull();
    expect(fs.existsSync(`${ruta}.entrante.rechazada-2026-10-30T12-00-00-000Z`)).toBe(true);

    const ajena = new Database(`${ruta}.entrante`);
    ajena.exec("CREATE TABLE otra (x)");
    ajena.close();
    expect(adoptarBaseEntrante(ruta, new Date("2026-10-30T13:00:00.000Z"))).toBeNull();
    expect(nombreEn(ruta)).toBe("actual");
  });
});
