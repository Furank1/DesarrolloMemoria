import { expect, test } from "@playwright/test";

/*
 * El panel de retroalimentación se abre desde su botón en la cabecera, queda
 * acoplado a la derecha del lienzo (sin taparlo ni estirarse) y, al cerrarse,
 * devuelve el foco a su botón. Se comprueba en un navegador real, con y sin
 * movimiento reducido.
 */

const ESTUDIANTE = { correo: "estetica.prueba@local.test", contrasena: "Marfil-Arcilla-2026" };

for (const movimiento of ["no-preference", "reduce"] as const) {
  test(`HU-19 el panel de retroalimentación se abre desde la cabecera y devuelve el foco (movimiento: ${movimiento})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: movimiento });
    const r = await page.request.post("/api/auth/login", { data: ESTUDIANTE });
    expect(r.ok()).toBeTruthy();
    const { token } = (await r.json()) as { token: string };
    await page.addInitScript((t) => {
      for (let id = 1; id <= 10; id++) localStorage.setItem(`der.recorrido.resolver.${id}`, "visto");
      localStorage.setItem("der.token", t);
    }, token);

    await page.goto("/estudiante/grupos");
    await page.getByRole("link", { name: /Bases de Datos · Sección 1/ }).click();
    await page.getByRole("link", { name: /Biblioteca universitaria/ }).click();
    const boton = page.getByRole("button", { name: /^Retroalimentación/ });
    await expect(boton).toBeVisible();

    await boton.click();
    const ventana = page.getByRole("region", { name: "Retroalimentación" });
    await expect(ventana).toBeVisible();
    await expect(boton).toHaveCount(0);

    // Acoplado: ocupa su columna completa, a la derecha del lienzo, sin escalarse.
    const panel = page.locator('[data-recorrido="ia"]');
    const caja = await panel.boundingBox();
    const lienzo = await page.locator('[data-recorrido="lienzo"]').boundingBox();
    expect(caja!.width).toBe(380);
    expect(lienzo!.x + lienzo!.width).toBeLessThanOrEqual(caja!.x + 1);
    expect(await panel.evaluate((e) => getComputedStyle(e).transform)).toBe("none");

    await page.getByRole("button", { name: "Cerrar la retroalimentación" }).click();
    await expect(ventana).toHaveCount(0);
    await expect(boton).toBeFocused();
  });
}
