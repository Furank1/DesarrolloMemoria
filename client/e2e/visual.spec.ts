import { expect, test, type Page } from "@playwright/test";

/*
 * Capturas de referencia de las pantallas principales, en claro y en oscuro.
 * Las cuentas son las de prueba de scripts/sembrar-verificacion.mjs. Las
 * fechas se ocultan en las capturas, porque cambian cada día.
 */

const ESTUDIANTE = { correo: "estetica.prueba@local.test", contrasena: "Marfil-Arcilla-2026" };
const DOCENTE = { correo: "docente.prueba@local.test", contrasena: "Pizarra-Docente-2026" };

/**
 * Un inicio de sesión por cuenta para toda la suite: la instancia de
 * verificación limita los intentos de acceso por IP, y una sesión por captura
 * lo superaría.
 */
const tokens = new Map<string, string>();

async function prepararSesion(page: Page, tema: "claro" | "oscuro", cuenta?: { correo: string; contrasena: string }) {
  let token: string | null = null;
  if (cuenta) {
    token = tokens.get(cuenta.correo) ?? null;
    if (!token) {
      const r = await page.request.post("/api/auth/login", { data: cuenta });
      expect(r.ok()).toBeTruthy();
      token = ((await r.json()) as { token: string }).token;
      tokens.set(cuenta.correo, token);
    }
  }
  await page.addInitScript(
    ([t, tema]) => {
      localStorage.setItem("der.tema", tema!);
      // El recorrido guiado no debe tapar las capturas.
      for (let id = 1; id <= 10; id++) {
        localStorage.setItem(`der.recorrido.${id}`, "visto");
        localStorage.setItem(`der.recorrido.resolver.${id}`, "visto");
      }
      if (t) localStorage.setItem("der.token", t);
      else localStorage.removeItem("der.token");
    },
    [token, tema] as const,
  );
}

/** Las fechas de las tablas y las relativas ("hace 1 min") marcadas con data-fecha. */
const fechas = (page: Page) => [page.locator("td.whitespace-nowrap"), page.locator("[data-fecha]")];

/* Retroalimentación simulada: las capturas no dependen de un proveedor real. */
const ACCESO_LISTO = {
  estado: "listo",
  proveedor: "gemini",
  modelo: "gemini-2.5-flash",
  sufijo: "x9Qa",
  verificadoEn: "2026-10-08 18:20:00",
  actualizadoEn: "2026-10-08 18:20:00",
};
const RETROALIMENTACION = {
  id: 1,
  creadoEn: "2026-10-08 20:00:00",
  proveedor: "gemini",
  modelo: "gemini-2.5-flash",
  resumen: "Tu diagrama ya capta la idea central: alumnos que piden libros. Conviene revisar cómo se identifica a cada alumno y dónde queda la fecha del préstamo.",
  observaciones: [
    { tipo: "acierto", aspecto: "entidad", pista: "«Alumno» representa bien a quienes piden libros: es un sinónimo válido de lo que pide el minimundo.", elementos: [{ id: "alumno", nombre: "Alumno", tipo: "entidad" }] },
    { tipo: "falta", aspecto: "clave", pista: "¿Qué dato del minimundo permite distinguir a un alumno de otro?", elementos: [{ id: "alumno", nombre: "Alumno", tipo: "entidad" }] },
    { tipo: "revisar", aspecto: "atributo", pista: "La fecha describe cada préstamo, no cada libro. ¿A qué elemento le pertenece?", elementos: [{ id: "fecha", nombre: "fecha", tipo: "atributo" }] },
  ],
  huella: "",
};

for (const tema of ["claro", "oscuro"] as const) {
  test.describe(`tema ${tema}`, () => {
    test("inicio de sesión", async ({ page }) => {
      await prepararSesion(page, tema);
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Inicia sesión" })).toBeVisible();
      await expect(page).toHaveScreenshot(`acceso-${tema}.png`);
    });

    test("inicio del estudiante", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante");
      await expect(page.getByRole("heading", { name: /Hola, Camila/ })).toBeVisible();
      await expect(page).toHaveScreenshot(`inicio-estudiante-${tema}.png`, { mask: fechas(page) });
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
      // Un diagrama antiguo se ancla al abrirse y se guarda enseguida: se espera a que termine.
      await page.waitForTimeout(300);
      await expect(page.getByText("Guardado", { exact: true })).toBeVisible({ timeout: 8000 });
      await expect(page).toHaveScreenshot(`diagramador-${tema}.png`);
    });

    test("diálogo de creación", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante/practica");
      await page.getByRole("button", { name: "Nuevo diagrama" }).click();
      await expect(page.getByRole("dialog", { name: "Nuevo diagrama de práctica" })).toBeVisible();
      await expect(page).toHaveScreenshot(`dialogo-${tema}.png`, { mask: fechas(page) });
    });

    test("acceso a IA", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/acceso-ia");
      await expect(page.getByRole("heading", { name: "¿Qué proveedor usarás?" })).toBeVisible();
      await expect(page).toHaveScreenshot(`acceso-ia-${tema}.png`);
    });

    test("grupos del estudiante", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante/grupos");
      await expect(page.getByRole("link", { name: /Bases de Datos · Sección 1/ })).toBeVisible();
      await expect(page).toHaveScreenshot(`grupos-estudiante-${tema}.png`);
    });

    test("ruta del grupo del estudiante", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.goto("/estudiante/grupos");
      await page.getByRole("link", { name: /Bases de Datos · Sección 1/ }).click();
      await expect(page.getByRole("link", { name: /Biblioteca universitaria/ })).toBeVisible();
      await expect(page.getByLabel("Hotel boutique, bloqueado")).toBeVisible();
      await expect(page).toHaveScreenshot(`grupo-estudiante-${tema}.png`, { mask: [page.getByText(/Guardado el/)] });
    });

    test("resolver con retroalimentación", async ({ page }) => {
      await prepararSesion(page, tema, ESTUDIANTE);
      await page.route("**/api/acceso-ia", (r) => r.fulfill({ json: { acceso: ACCESO_LISTO } }));
      await page.route("**/api/retroalimentacion/*", (r) => r.fulfill({ json: { retroalimentaciones: [RETROALIMENTACION] } }));
      await page.goto("/estudiante/grupos");
      await page.getByRole("link", { name: /Bases de Datos · Sección 1/ }).click();
      await page.getByRole("link", { name: /Biblioteca universitaria/ }).click();
      await expect(page.getByRole("button", { name: /Guardado/ })).toBeVisible();
      await page.getByRole("button", { name: /^Retroalimentación/ }).click();
      await expect(page.getByText(/idea central/)).toBeVisible();
      // Con una figura seleccionada aparece el inspector, corrido a la izquierda de la ventana de retroalimentación.
      await page.locator(".react-flow__node", { hasText: "Alumno" }).click();
      await expect(page.getByRole("complementary", { name: "Propiedades" })).toBeVisible();
      // Un diagrama antiguo se ancla al abrirse y se guarda con la siguiente edición: se espera a que termine.
      await page.waitForTimeout(300);
      await expect(page.getByText("Guardado", { exact: true })).toBeVisible({ timeout: 8000 });
      await expect(page).toHaveScreenshot(`resolver-${tema}.png`, { mask: [page.getByText(/1 de 1 ·/)] });
    });

    test("inicio del docente", async ({ page }) => {
      await prepararSesion(page, tema, DOCENTE);
      await page.goto("/docente");
      await expect(page.getByRole("region", { name: "Esta semana" })).toBeVisible();
      // El saludo cambia con la hora y el rango de la semana, cada día.
      await expect(page).toHaveScreenshot(`inicio-docente-${tema}.png`, { fullPage: true, mask: [page.getByRole("heading", { level: 1 }), page.getByText(/^Del \d+ /)] });
    });

    test("ejercicios del docente", async ({ page }) => {
      await prepararSesion(page, tema, DOCENTE);
      await page.goto("/docente/ejercicios");
      await expect(page.getByRole("link", { name: "Biblioteca universitaria" })).toBeVisible();
      await expect(page).toHaveScreenshot(`ejercicios-${tema}.png`, { mask: fechas(page) });
    });

    test("editor del docente", async ({ page }) => {
      await prepararSesion(page, tema, DOCENTE);
      await page.goto("/docente/ejercicios");
      await page.getByRole("link", { name: "Clínica veterinaria" }).click();
      await expect(page.getByRole("group", { name: "Para publicar" })).toBeVisible();
      await expect(page.getByRole("button", { name: /Guardado/ })).toBeVisible();
      await expect(page).toHaveScreenshot(`editor-docente-${tema}.png`);
    });

    test("grupo del docente", async ({ page }) => {
      await prepararSesion(page, tema, DOCENTE);
      await page.goto("/docente/grupos");
      await page.getByRole("link", { name: /Bases de Datos/ }).click();
      await expect(page.getByRole("heading", { name: /Bases de Datos/ })).toBeVisible();
      // Con integrantes y ruta, el grupo abre en el avance; los integrantes se piden.
      await page.getByRole("tab", { name: /Integrantes/ }).click();
      await expect(page).toHaveScreenshot(`grupo-${tema}.png`, { mask: fechas(page) });
      // El panel para agregar varios estudiantes de una vez.
      await page.getByRole("button", { name: "Agregar estudiantes" }).click();
      await page.getByRole("dialog", { name: "Agregar estudiantes" }).getByLabel(/Elegir todos/).check();
      await expect(page).toHaveScreenshot(`grupo-agregar-${tema}.png`);
      await page.keyboard.press("Escape");
      // Las otras pestañas: la ruta (HU-15) y el avance (HU-17).
      await page.getByRole("tab", { name: "Ruta" }).click();
      await expect(page.getByRole("listitem", { name: "Nivel Básico" })).toBeVisible();
      await expect(page).toHaveScreenshot(`grupo-ruta-${tema}.png`);
      await page.getByRole("tab", { name: "Avance" }).click();
      await expect(page.getByRole("region", { name: "Avance del grupo" }).getByRole("table")).toBeVisible();
      await expect(page).toHaveScreenshot(`grupo-avance-${tema}.png`, { mask: fechas(page) });
    });

    test("solución de un integrante", async ({ page }) => {
      await prepararSesion(page, tema, DOCENTE);
      await page.goto("/docente/grupos");
      await page.getByRole("link", { name: /Bases de Datos/ }).click();
      await page.getByRole("tab", { name: "Avance" }).click();
      await page.getByRole("link", { name: /Ver la solución de Camila Estética en «Biblioteca universitaria»/ }).click();
      await expect(page.getByText(/Una biblioteca presta libros/)).toBeVisible();
      await expect(page).toHaveScreenshot(`solucion-integrante-${tema}.png`, { mask: [page.getByText(/Guardado el/)] });
    });
  });
}
