import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { huellaSemantica, type Diagrama } from "@der/shared";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";
import { useAccesoIA } from "../src/ia/estado";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const estudiante = { id: 2, nombre: "Camila Rojas", correo: "camila@u.cl", rol: "estudiante", estado: "activa" };
const LISTO = { estado: "listo", proveedor: "gemini", modelo: "gemini-2.5-flash", sufijo: "x9Qa", verificadoEn: "2026-10-08 12:00:00", actualizadoEn: "2026-10-08 12:00:00" };
const SIN = { estado: "sin-configurar", proveedor: null, modelo: null, sufijo: null, verificadoEn: null, actualizadoEn: null };

const atributo = (id: string, nombre: string, clave = "ninguna") => ({ id, tipo: "atributo", nombre, x: 0, y: 80, clave, multivaluado: false, derivado: false, compuesto: false });
/** Entidad con clave, sin observaciones de notación. */
const COMPLETO = {
  version: 1,
  nodos: [{ id: "alumno", tipo: "entidad", nombre: "Alumno", x: 0, y: 0, debil: false }, atributo("rut", "rut", "clave")],
  aristas: [{ id: "a1", tipo: "pertenencia", duenio: "alumno", atributo: "rut" }],
};
/** Entidad sin clave: una observación de notación. */
const SIN_CLAVE = { version: 1, nodos: [{ id: "alumno", tipo: "entidad", nombre: "Alumno", x: 0, y: 0, debil: false }], aristas: [] };

const RETRO = {
  id: 1,
  creadoEn: "2026-10-08 12:00:00",
  proveedor: "gemini",
  modelo: "gemini-2.5-flash",
  resumen: "Buen comienzo.",
  observaciones: [
    { tipo: "acierto", aspecto: "entidad", pista: "Alumno está bien identificada.", elementos: [{ id: "alumno", nombre: "Alumno", tipo: "entidad" }] },
    { tipo: "falta", aspecto: "relacion", pista: "¿Con qué se relaciona el alumno?", elementos: [{ id: "borrado", nombre: "Pide", tipo: "relacion" }] },
  ],
  huella: "otra huella",
};

let acceso: typeof LISTO | typeof SIN;
let contenido: typeof COMPLETO | typeof SIN_CLAVE;
let historial: (typeof RETRO)[];
let responderPost: (init?: RequestInit) => Promise<Response>;
let peticiones: { metodo: string; url: string }[];

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  useAccesoIA.setState({ acceso: null, error: null, cargando: false });
  acceso = LISTO;
  contenido = COMPLETO;
  historial = [];
  peticiones = [];
  responderPost = () => respuesta(201, { retroalimentacion: { ...RETRO, id: 9, resumen: "Retroalimentación nueva." } });
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    peticiones.push({ metodo, url });
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/acceso-ia")) return respuesta(200, { acceso });
    if (url.endsWith("/resolucion/3") && metodo === "POST") {
      return respuesta(200, {
        ejercicio: { id: 3, titulo: "Biblioteca", minimundo: "Socios y libros.", dificultad: "basico" },
        diagrama: { id: 7, titulo: "Biblioteca", enunciado: "", ejercicioId: 3, contenido, actualizadoEn: "2026-10-08 12:00:00" },
        terminadoEn: null,
      });
    }
    if (url.endsWith("/retroalimentacion/7") && metodo === "GET") return respuesta(200, { retroalimentaciones: historial });
    if (url.endsWith("/retroalimentacion/7") && metodo === "POST") return responderPost(init);
    if (url.endsWith("/diagramas/7")) return respuesta(200, { diagrama: {} });
    if (url.endsWith("/resolucion/3/terminado")) return respuesta(200, { terminadoEn: "2026-10-08 13:00:00" });
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar() {
  return render(
    <MemoryRouter initialEntries={["/estudiante/ejercicios/3"]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function abrirVentana() {
  fireEvent.click(await screen.findByRole("button", { name: /^Retroalimentación/ }));
  return screen.findByRole("region", { name: "Retroalimentación" });
}

const posts = () => peticiones.filter((p) => p.metodo === "POST" && p.url.endsWith("/retroalimentacion/7"));

describe("HU-19 panel de retroalimentación", () => {
  // La vista se carga de forma diferida: compilarla la primera vez (con el diagramador) se hace aquí,
  // con su propio plazo, y no dentro del primer caso, donde con toda la suite en paralelo superaba los 5 s.
  beforeAll(() => import("../src/vistas/estudiante/ResolverEjercicio"), 30_000);

  it("sin acceso invita a configurarlo", async () => {
    acceso = SIN;
    montar();
    const panel = await abrirVentana();
    expect(await within(panel).findByRole("heading", { name: "Configura tu acceso a IA" })).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /Ir a Acceso a IA/ })).toHaveAttribute("href", "/acceso-ia");
  });

  it("pide la retroalimentación, la muestra y abre sola su ventana", async () => {
    montar();
    // El ejercicio va en una ventana fija, con su minimundo y sin botón para cerrarla.
    const ejercicio = await screen.findByRole("region", { name: "Biblioteca" });
    expect(within(ejercicio).getByText("Socios y libros.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /minimundo/i })).toBeNull();
    expect(screen.queryByRole("region", { name: "Retroalimentación" })).toBeNull();
    fireEvent.keyDown(document, { key: "Enter", ctrlKey: true });
    const panel = await screen.findByRole("region", { name: "Retroalimentación" });
    expect(await within(panel).findByText("Retroalimentación nueva.")).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(within(panel).getByText("Apoyo automatizado")).toBeInTheDocument();
    expect(within(panel).getByText("Bien resuelto")).toBeInTheDocument();

    // Al cerrarla vuelve el botón flotante, con el foco, para abrirla de nuevo.
    fireEvent.click(within(panel).getByRole("button", { name: "Cerrar la retroalimentación" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Retroalimentación" })).toBeNull());
    expect(screen.getByRole("button", { name: /^Retroalimentación/ })).toHaveFocus();
  });

  it("con observaciones de notación no se puede pedir: las lista para corregirlas", async () => {
    contenido = SIN_CLAVE;
    montar();
    const panel = await abrirVentana();
    expect(await within(panel).findByRole("button", { name: "Revisar" })).toBeDisabled();
    expect(within(panel).getByText(/Corrige la observación de notación/)).toBeInTheDocument();
    const lista = within(panel).getByRole("list", { name: "Observaciones de notación" });
    expect(within(lista).getByRole("button", { name: /«Alumno» no tiene un atributo clave/ })).toBeInTheDocument();

    // Ni el atajo ni el botón de la ventana la envían.
    fireEvent.keyDown(document, { key: "Enter", ctrlKey: true });
    fireEvent.click(within(panel).getByRole("button", { name: "Revisar" }));
    await new Promise((r) => setTimeout(r, 50));
    expect(posts()).toHaveLength(0);
  });

  it("muestra el historial, avisa si el diagrama cambió y tacha lo que ya no existe", async () => {
    historial = [RETRO, { ...RETRO, id: 2, resumen: "Segunda revisión." }];
    montar();
    const panel = await abrirVentana();
    expect(await within(panel).findByText("Segunda revisión.")).toBeInTheDocument();
    expect(within(panel).getByText(/2 de 2/)).toBeInTheDocument();
    expect(within(panel).getByText(/Tu diagrama cambió/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Retroalimentación anterior" }));
    expect(await within(panel).findByText("Buen comienzo.")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Ir a Alumno en el diagrama" })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: /Pide, ya no está en tu diagrama/ })).toHaveAttribute("aria-disabled", "true");
  });

  it("si la última revisión no deja nada por atender, ofrece marcar la solución como terminada (HU-13)", async () => {
    historial = [{ ...RETRO, observaciones: [RETRO.observaciones[0]!], huella: huellaSemantica(COMPLETO as Diagrama) }];
    montar();
    const panel = await abrirVentana();
    fireEvent.click(await within(panel).findByRole("button", { name: "Marcar como terminado" }));
    await waitFor(() => expect(peticiones.some((p) => p.metodo === "PUT" && p.url.endsWith("/resolucion/3/terminado"))).toBe(true));
    expect(await screen.findByRole("switch", { name: "Terminado" })).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(within(panel).queryByRole("button", { name: "Marcar como terminado" })).toBeNull());
  });

  it("explica un error del proveedor con su acción y permite cancelar la espera", async () => {
    responderPost = () => respuesta(422, { error: "El proveedor no aceptó la clave. Revisa que esté completa y vigente.", codigo: "clave-invalida" });
    montar();
    const panel = await abrirVentana();
    fireEvent.click(await within(panel).findByRole("button", { name: "Revisar" }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("no aceptó la clave");
    expect(within(panel).getByRole("link", { name: /Revisar mi acceso a IA/ })).toBeInTheDocument();
    expect(useSesion.getState().usuario).not.toBeNull();

    responderPost = (init) =>
      new Promise((_resolver, rechazar) => init?.signal?.addEventListener("abort", () => rechazar(new DOMException("abortado", "AbortError"))));
    fireEvent.click(within(panel).getByRole("button", { name: "Revisar" }));
    fireEvent.click(await within(panel).findByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(within(panel).queryByRole("status", { name: "Generando la retroalimentación" })).toBeNull());
    expect(within(panel).queryByRole("alert")).toBeNull();
  });
});
