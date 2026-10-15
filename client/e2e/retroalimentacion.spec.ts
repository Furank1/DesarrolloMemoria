import { expect, test, type Page } from "@playwright/test";

/*
 * La ventana de retroalimentación se despliega desde su botón flotante y
 * vuelve a él al cerrarse. Aquí se comprueba en un navegador real (con y sin
 * movimiento reducido) que abre, cierra y devuelve el foco, y que en ningún
 * cuadro de la animación algo se ve estirado: la superficie cambia su tamaño
 * real, nunca una escala, y la ventana conserva su ancho mientras se descubre.
 */

const ESTUDIANTE = { correo: "estetica.prueba@local.test", contrasena: "Marfil-Arcilla-2026" };

/** Pulsa el control y registra, cuadro a cuadro, la transformación de la superficie y el ancho de la ventana. */
function registrarCuadros(page: Page, selectorControl: string) {
  return page.evaluate(async (selector) => {
    const superficie = document.querySelector<HTMLElement>('[data-recorrido="ia"]')!;
    const cuadros: { transformacion: string; anchoVentana: number | null }[] = [];
    document.querySelector<HTMLElement>(selector)!.click();
    const inicio = performance.now();
    while (performance.now() - inicio < 700) {
      await new Promise((r) => requestAnimationFrame(r));
      const ventana = document.getElementById("ventana-retroalimentacion");
      cuadros.push({ transformacion: getComputedStyle(superficie).transform, anchoVentana: ventana ? ventana.getBoundingClientRect().width : null });
    }
    return cuadros;
  }, selectorControl);
}

for (const movimiento of ["no-preference", "reduce"] as const) {
  test(`HU-19 la ventana de retroalimentación se abre desde su botón y vuelve a él (movimiento: ${movimiento})`, async ({ page }) => {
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

    const alAbrir = await registrarCuadros(page, '[data-recorrido="ia"] button');
    const ventana = page.getByRole("region", { name: "Retroalimentación" });
    await expect(ventana).toBeVisible();
    await expect(boton).toHaveCount(0);

    const alCerrar = await registrarCuadros(page, '[aria-label="Cerrar la retroalimentación"]');
    await expect(ventana).toHaveCount(0);
    await expect(boton).toBeFocused();

    for (const cuadro of [...alAbrir, ...alCerrar]) {
      expect(cuadro.transformacion).toBe("none");
      // 400 de la superficie menos su borde.
      if (cuadro.anchoVentana !== null) expect(cuadro.anchoVentana).toBe(398);
    }
  });
}
