import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { guardarToken } from "../src/api/cliente";
import { useSesion } from "../src/estado/sesion";

function respuesta(estado: number, cuerpo: unknown) {
  return Promise.resolve(new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));
}

const docente = { id: 1, nombre: "Renzo Angles", correo: "r@u.cl", rol: "docente", estado: "activa" };
const cuentas = [
  { id: 2, nombre: "Camila Rojas", correo: "camila@u.cl", estado: "activa", creadoEn: "2026-09-10 12:00:00", desactivadoEn: null, grupos: [{ id: 1, nombre: "Sección 1" }, { id: 5, nombre: "Sección 2" }] },
  { id: 3, nombre: "Tomás Muñoz", correo: "tomas@u.cl", estado: "desactivada", creadoEn: "2026-09-11 12:00:00", desactivadoEn: "2026-09-20 12:00:00", grupos: [] },
];

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada);
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: docente });
    if (url.endsWith("/cuentas")) return respuesta(200, { cuentas });
    if (url.endsWith("/cuentas/eliminadas")) return respuesta(200, { eliminadas: [] });
    if (url.endsWith("/impacto")) return respuesta(200, { diagramas: 3, retroalimentaciones: 5, grupos: 1 });
    return respuesta(404, { error: "no" });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar() {
  return render(
    <MemoryRouter initialEntries={["/docente/cuentas"]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HU-05 cuentas (cliente)", () => {
  it("muestra las cuentas con sus grupos y permite buscar y filtrar", async () => {
    montar();
    expect(await screen.findByText("Camila Rojas")).toBeInTheDocument();
    // Con más de un grupo se nombran todos, no solo cuántos son.
    const grupos = within(screen.getByText("Camila Rojas").closest("tr")!).getAllByRole("listitem");
    expect(grupos.map((g) => g.textContent)).toEqual(["Sección 1", "Sección 2"]);
    expect(screen.getByText("Tomás Muñoz")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Buscar por nombre o correo"), { target: { value: "TOMAS@" } });
    expect(screen.queryByText("Camila Rojas")).toBeNull();
    expect(screen.getByText("Tomás Muñoz")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Buscar por nombre o correo"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("radio", { name: /Activas/ }));
    expect(screen.getByText("Camila Rojas")).toBeInTheDocument();
    expect(screen.queryByText("Tomás Muñoz")).toBeNull();
  });

  it("filtra a los estudiantes activos sin grupo y lo dice en la bajada", async () => {
    cuentas.push({ id: 4, nombre: "Ana Pérez", correo: "ana@u.cl", estado: "activa", creadoEn: "2026-10-01 12:00:00", desactivadoEn: null, grupos: [] });
    try {
      montar();
      expect(await screen.findByText("Un estudiante se registró y todavía no tiene grupo. Agrégalo para que vea una ruta.")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("radio", { name: /Sin grupo/ }));
      expect(screen.getByText("Ana Pérez")).toBeInTheDocument();
      // Tomás tampoco tiene grupo, pero su cuenta está desactivada.
      expect(screen.queryByText("Tomás Muñoz")).toBeNull();
      expect(screen.getByRole("link", { name: "Agregar a un grupo" })).toHaveAttribute("href", "/docente/grupos");
    } finally {
      cuentas.pop();
    }
  });

  it("advierte lo que se pierde y exige escribir el correo antes de eliminar", async () => {
    montar();
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar a Camila Rojas" }));
    const dialogo = await screen.findByRole("dialog");
    expect(await within(dialogo).findByText(/3 diagramas y 5 retroalimentaciones/)).toBeInTheDocument();
    const boton = within(dialogo).getByRole("button", { name: "Eliminar definitivamente" });
    expect(boton).toBeDisabled();
    fireEvent.change(within(dialogo).getByLabelText(/escribe el correo/), { target: { value: "otro@u.cl" } });
    expect(boton).toBeDisabled();
    fireEvent.change(within(dialogo).getByLabelText(/escribe el correo/), { target: { value: "camila@u.cl" } });
    expect(boton).toBeEnabled();
  });
});
