import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

async function abrirPestana() {
  fireEvent.mouseDown(await screen.findByRole("tab", { name: /Retroalimentación/ }));
  return screen.findByRole("tabpanel", { name: /Retroalimentación/ });
}

const posts = () => peticiones.filter((p) => p.metodo === "POST" && p.url.endsWith("/retroalimentacion/7"));

describe("HU-19 panel de retroalimentación", () => {
  it("sin acceso invita a configurarlo", async () => {
    acceso = SIN;
    montar();
    const panel = await abrirPestana();
    expect(await within(panel).findByRole("heading", { name: "Configura tu acceso a IA" })).toBeInTheDocument();
    expect(within(panel).getByRole("link", { name: /Ir a Acceso a IA/ })).toHaveAttribute("href", "/acceso-ia");
  });

  it("pide la retroalimentación, la muestra y cambia sola a su pestaña", async () => {
    montar();
    await screen.findByRole("tab", { name: /Minimundo/, selected: true });
    fireEvent.keyDown(document, { key: "Enter", ctrlKey: true });
    const panel = await screen.findByRole("tabpanel", { name: /Retroalimentación/ });
    expect(await within(panel).findByText("Retroalimentación nueva.")).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
    expect(within(panel).getByText("Apoyo automatizado")).toBeInTheDocument();
    expect(within(panel).getByText("Bien resuelto")).toBeInTheDocument();
  });

  it("advierte las observaciones de notación antes de enviarla", async () => {
    contenido = SIN_CLAVE;
    montar();
    const panel = await abrirPestana();
    fireEvent.click(await within(panel).findByRole("button", { name: /Pedir retroalimentación/ }));
    const dialogo = await screen.findByRole("dialog", { name: "Tu diagrama tiene observaciones de notación" });
    expect(within(dialogo).getByText(/1 observación de notación/)).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Revisar primero" }));
    expect(posts()).toHaveLength(0);

    fireEvent.click(within(panel).getByRole("button", { name: /Pedir retroalimentación/ }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Pedir de todos modos" }));
    expect(await within(panel).findByText("Retroalimentación nueva.")).toBeInTheDocument();
    expect(posts()).toHaveLength(1);
  });

  it("muestra el historial, avisa si el diagrama cambió y tacha lo que ya no existe", async () => {
    historial = [RETRO, { ...RETRO, id: 2, resumen: "Segunda revisión." }];
    montar();
    const panel = await abrirPestana();
    expect(await within(panel).findByText("Segunda revisión.")).toBeInTheDocument();
    expect(within(panel).getByText(/2 de 2/)).toBeInTheDocument();
    expect(within(panel).getByText(/Tu diagrama cambió/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Retroalimentación anterior" }));
    expect(await within(panel).findByText("Buen comienzo.")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Ir a Alumno en el diagrama" })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: /Pide, ya no está en tu diagrama/ })).toHaveAttribute("aria-disabled", "true");
  });

  it("explica un error del proveedor con su acción y permite cancelar la espera", async () => {
    responderPost = () => respuesta(422, { error: "El proveedor no aceptó la clave. Revisa que esté completa y vigente.", codigo: "clave-invalida" });
    montar();
    const panel = await abrirPestana();
    fireEvent.click(await within(panel).findByRole("button", { name: /Pedir retroalimentación/ }));
    expect(await within(panel).findByRole("alert")).toHaveTextContent("no aceptó la clave");
    expect(within(panel).getByRole("link", { name: /Revisar mi acceso a IA/ })).toBeInTheDocument();
    expect(useSesion.getState().usuario).not.toBeNull();

    responderPost = (init) =>
      new Promise((_resolver, rechazar) => init?.signal?.addEventListener("abort", () => rechazar(new DOMException("abortado", "AbortError"))));
    fireEvent.click(within(panel).getByRole("button", { name: /Pedir retroalimentación/ }));
    fireEvent.click(await within(panel).findByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(within(panel).queryByRole("status", { name: "Generando la retroalimentación" })).toBeNull());
    expect(within(panel).queryByRole("alert")).toBeNull();
  });
});
