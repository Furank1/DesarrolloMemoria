import { expect, test, type Page } from "@playwright/test";

/*
 * Capturas de referencia de las pantallas principales, en claro y en oscuro.
 * Las cuentas son las de prueba de scripts/sembrar-verificacion.mjs. Las
 * fechas se ocultan en las capturas, porque cambian cada día.
 */

const ESTUDIANTE = { correo: "estetica.prueba@local.test", contrasena: "Marfil-Arcilla-2026" };
const DOCENTE = { correo: "docente.prueba@local.test", contrasena: "Pizarra-Docente-2026" };

async function prepararSesion(page: Page, tema: "claro" | "oscuro", cuenta?: { correo: string; contrasena: string }) {
  let token: string | null = null;
  if (cuenta) {
    const r = await page.request.post("/api/auth/login", { data: cuenta });
    expect(r.ok()).toBeTruthy();
    token = ((await r.json()) as { token: string }).token;
  }
  await page.addInitScript(
    ([t, tema]) => {
      localStorage.setItem("der.tema", tema!);
      // El recorrido guiado no debe tapar las capturas.
      for (let id = 1; id <= 10; id++) localStorage.setItem(`der.recorrido.${id}`, "visto");
      if (t) localStorage.setItem("der.token", t);
      else localStorage.removeItem("der.token");
    },
    [token, tema] as const,
  );
}

const fechas = (page: Page) => [page.locator("td.whitespace-nowrap")];

for (const tema of ["claro", "oscuro"] as const) {
  test.describe(`tema ${tema}`, () => {
    test("inicio de sesión", async ({ page }) => {
      await prepararSesion(page, tema);
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
      await expect(page).toHaveScreenshot(`acceso-${tema}.png`);
    });

    test("inicio del estudiante", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante");
      await expect(page.getByRole("heading", { name: /Hola, Camila/ })).toBeVisible();
      await expect(page).toHaveScreenshot(`inicio-estudiante-${tema}.png`);
    });

    test("práctica libre", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante/practica");
      await expect(page.getByRole("link", { name: "Biblioteca" })).toBeVisible();
      await expect(page).toHaveScreenshot(`practica-${tema}.png`, { mask: fechas(page) });
    });

    test("diagramador con un diagrama", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante/practica");
      await page.getByRole("link", { name: "Biblioteca" }).click();
      await expect(page.getByRole("button", { name: /Guardado/ })).toBeVisible();
      await expect(page.locator(".react-flow__node")).toHaveCount(8);
      await expect(page).toHaveScreenshot(`diagramador-${tema}.png`);
    });

    test("diálogo de creación", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante/practica");
      await page.getByRole("button", { name: "Nuevo diagrama" }).click();
      await expect(page.getByRole("dialog", { name: "Nuevo diagrama de práctica" })).toBeVisible();
      await expect(page).toHaveScreenshot(`dialogo-${tema}.png`, { mask: fechas(page) });
    });

    test("paleta de comandos", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante");
      await expect(page.getByRole("heading", { name: /Hola, Camila/ })).toBeVisible();
      await page.keyboard.press("Control+k");
      await expect(page.getByRole("option", { name: /Biblioteca/ })).toBeVisible();
      await expect(page).toHaveScreenshot(`paleta-${tema}.png`);
    });

    test("ejercicios del docente", async ({ page }) => {
      await prepararSesion(page, tema, DOCENTE);
      await page.goto("/docente/ejercicios");
      await expect(page.getByRole("link", { name: "Biblioteca universitaria" })).toBeVisible();
      await expect(page).toHaveScreenshot(`ejercicios-${tema}.png`, { mask: fechas(page) });
    });

    test("grupo del docente", async ({ page }) => {
      await prepararSesion(page, tema, DOCENTE);
      await page.goto("/docente/grupos");
      await page.getByRole("link", { name: /Bases de Datos/ }).click();
      await expect(page.getByRole("heading", { name: /Bases de Datos/ })).toBeVisible();
      await expect(page).toHaveScreenshot(`grupo-${tema}.png`, { mask: fechas(page) });
    });
  });
}
