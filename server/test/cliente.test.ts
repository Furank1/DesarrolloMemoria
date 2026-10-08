import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearApp } from "../src/app.js";

/** En el despliegue, el servidor entrega también el cliente compilado. */
describe("cliente compilado", () => {
  let dist: string;
  let app: ReturnType<typeof crearApp>;

  beforeAll(() => {
    dist = fs.mkdtempSync(path.join(os.tmpdir(), "cliente-"));
    fs.mkdirSync(path.join(dist, "assets"));
    fs.writeFileSync(path.join(dist, "index.html"), "<!doctype html><title>Plataforma DER</title>");
    fs.writeFileSync(path.join(dist, "assets", "app-abc123.js"), "console.log(1);");
    app = crearApp({ clienteDist: dist });
  });
  afterAll(() => fs.rmSync(dist, { recursive: true, force: true }));

  it("entrega index.html en las rutas del cliente, sin guardarlo en caché", async () => {
    for (const ruta of ["/", "/login", "/estudiante/practica/3"]) {
      const r = await request(app).get(ruta);
      expect(r.status).toBe(200);
      expect(r.text).toContain("Plataforma DER");
      expect(r.headers["cache-control"]).toBe("no-cache");
    }
  });

  it("entrega los archivos con hash con caché larga y no confunde uno inexistente con la página", async () => {
    const r = await request(app).get("/assets/app-abc123.js");
    expect(r.status).toBe(200);
    expect(r.headers["cache-control"]).toContain("immutable");
    expect((await request(app).get("/assets/no-existe.js")).status).toBe(404);
  });

  it("la API sigue respondiendo y sus rutas desconocidas dan 404 en JSON", async () => {
    expect((await request(app).get("/api/salud")).body).toEqual({ ok: true });
    const r = await request(app).get("/api/no-existe");
    expect(r.status).toBe(404);
    expect(r.body).toEqual({ error: "Ruta no encontrada." });
  });

  it("envía cabeceras de seguridad: solo scripts propios y ninguna conexión fuera del servidor", async () => {
    const r = await request(app).get("/login");
    const csp = String(r.headers["content-security-policy"]);
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("font-src 'self' data: https://fonts.gstatic.com");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("sin cliente compilado, solo existe la API", async () => {
    expect((await request(crearApp({ clienteDist: null })).get("/login")).status).toBe(404);
  });
});
