import { expect, test } from "@playwright/test";

/*
 * HU-02. Cerrar sesión desde el menú de la cuenta. Va en un navegador real
 * porque el menú es un flotante de Radix que jsdom no alcanza a ubicar.
 */

const ESTUDIANTE = { correo: "estetica.prueba@local.test", contrasena: "Marfil-Arcilla-2026" };

test("HU-02 cerrar sesión desde el menú de la cuenta vuelve al acceso y descarta el token", async ({ page }) => {
  const r = await page.request.post("/api/auth/login", { data: ESTUDIANTE });
  expect(r.ok()).toBeTruthy();
  const { token } = (await r.json()) as { token: string };
  await page.addInitScript((t) => {
    // Solo la primera carga: al volver a /login no se debe reponer el token.
    if (!sessionStorage.getItem("der.prueba-sesion")) {
      sessionStorage.setItem("der.prueba-sesion", "1");
      localStorage.setItem("der.token", t);
    }
  }, token);

  await page.goto("/estudiante");
  await page.getByRole("button", { name: /Menú de la cuenta/ }).click();
  await page.getByRole("menuitem", { name: "Cerrar sesión" }).click();

  await expect(page.getByRole("heading", { name: "Iniciar sesión" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => localStorage.getItem("der.token"))).toBeNull();
});
