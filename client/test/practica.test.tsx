import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";

function respuesta(estado: number, cuerpo?: unknown) {
  return Promise.resolve(
    estado === 204 ? new Response(null, { status: 204 }) : new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }),
  );
}

const estudiante = { id: 2, nombre: "Camila Rojas", correo: "camila@u.cl", rol: "estudiante", estado: "activa" };
const guardado = {
  id: 7,
  titulo: "Biblioteca",
  enunciado: "Socios que piden libros.",
  ejercicioId: null,
  contenido: { version: 1, nodos: [{ id: "ent-1", tipo: "entidad", nombre: "Socio", x: 0, y: 0, debil: false }], aristas: [] },
  actualizadoEn: "2026-09-28 12:00:00",
};

let diagramas: { id: number; titulo: string; elementos: number; creadoEn: string; actualizadoEn: string }[];
let peticiones: { metodo: string; url: string; cuerpo: unknown }[];

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  diagramas = [{ id: 7, titulo: "Biblioteca", elementos: 1, creadoEn: "2026-09-28 10:00:00", actualizadoEn: "2026-09-28 12:00:00" }];
  peticiones = [];
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    peticiones.push({ metodo, url, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/diagramas") && metodo === "GET") return respuesta(200, { diagramas });
    if (url.endsWith("/diagramas") && metodo === "POST") return respuesta(201, { diagrama: { ...guardado, id: 8, titulo: "Clínica", enunciado: "", contenido: { version: 1, nodos: [], aristas: [] } } });
    if (url.endsWith("/diagramas/7") && metodo === "DELETE") {
      diagramas = [];
      return respuesta(204);
    }
    if (/\/diagramas\/\d+$/.test(url) && metodo === "GET") return respuesta(200, { diagrama: url.endsWith("/7") ? guardado : { ...guardado, id: 8, titulo: "Clínica" } });
    if (/\/diagramas\/\d+$/.test(url) && metodo === "PUT") return respuesta(200, { diagrama: guardado });
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar(ruta = "/estudiante/practica") {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HU-10 práctica libre (cliente)", () => {
  it("lista los diagramas y elimina uno con confirmación", async () => {
    montar();
    expect(await screen.findByRole("link", { name: "Biblioteca" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Eliminar Biblioteca" }));
    const dialogo = await screen.findByRole("dialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Eliminar" }));
    expect(await screen.findByText("Todavía no tienes diagramas de práctica")).toBeInTheDocument();
    expect(peticiones.some((p) => p.metodo === "DELETE" && p.url.endsWith("/diagramas/7"))).toBe(true);
  });

  it("crear exige título y luego abre el diagrama nuevo", async () => {
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Nuevo diagrama" }));
    const dialogo = await screen.findByRole("dialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Crear y abrir" }));
    expect(await within(dialogo).findByText("Ponle un título al diagrama.")).toBeInTheDocument();
    fireEvent.change(within(dialogo).getByLabelText("Título"), { target: { value: "Clínica" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Crear y abrir" }));
    expect(await screen.findByRole("textbox", { name: "Título del diagrama" })).toHaveValue("Clínica");
    expect(peticiones.find((p) => p.metodo === "POST")?.cuerpo).toEqual({ titulo: "Clínica", enunciado: "" });
  });

  it("si el diagrama se abrió desde el inicio, vuelve al inicio", async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/estudiante/practica/7", state: { titulo: "Biblioteca", desde: "inicio" } }]}>
        <Routes>
          <Route path="/*" element={<App />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByLabelText("Enunciado propio")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/estudiante");
    expect(screen.queryByRole("link", { name: "Práctica libre" })).toBeNull();
  });

  it("abre un diagrama guardado con su enunciado y guarda los cambios solo", async () => {
    montar("/estudiante/practica/7");
    expect(await screen.findByLabelText("Enunciado propio")).toHaveValue("Socios que piden libros.");
    expect(screen.getByText(/1 entidad · 0 relaciones/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Guardado/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /observación/ })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Enunciado propio"), { target: { value: "Socios, libros y préstamos." } });
    expect(screen.getByRole("button", { name: /Cambios sin guardar/ })).toBeEnabled();
    await waitFor(() => expect(peticiones.some((p) => p.metodo === "PUT")).toBe(true), { timeout: 3000 });
    const put = peticiones.find((p) => p.metodo === "PUT")!;
    expect(put.url).toMatch(/\/diagramas\/7$/);
    expect(put.cuerpo).toMatchObject({ titulo: "Biblioteca", enunciado: "Socios, libros y préstamos.", contenido: guardado.contenido });
    expect(await screen.findByRole("button", { name: /Guardado/ })).toBeDisabled();
  });
});
