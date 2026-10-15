import { render, screen, within } from "@testing-library/react";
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
const ejercicio = (id: number, titulo: string, dificultad: string, estado: string, retroalimentaciones = 0) => ({
  id,
  titulo,
  dificultad,
  estado,
  actualizadoEn: estado === "sin-empezar" ? null : "2026-10-08 12:00:00",
  retroalimentaciones,
});
const RUTA = {
  grupo: { id: 4, nombre: "Sección 1", descripcion: "Primer semestre" },
  niveles: [
    { nivel: "basico", desbloqueado: true, faltan: 1, ejercicios: [ejercicio(1, "Biblioteca", "basico", "terminado", 2), ejercicio(2, "Hotel", "basico", "en-curso")] },
    { nivel: "intermedio", desbloqueado: false, faltan: 1, ejercicios: [ejercicio(3, "Clínica", "intermedio", "sin-empezar")] },
  ],
  completados: 1,
  total: 3,
};

let grupos: unknown[];

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  useAccesoIA.setState({ acceso: null, error: null, cargando: false });
  grupos = [RUTA];
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada) => {
    const url = String(entrada);
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/acceso-ia")) return respuesta(200, { acceso: { estado: "sin-configurar", proveedor: null, modelo: null, sufijo: null, verificadoEn: null, actualizadoEn: null } });
    if (url.endsWith("/progresion")) return respuesta(200, { grupos });
    if (url.endsWith("/progresion/4")) return respuesta(200, { ruta: RUTA });
    if (url.endsWith("/diagramas")) return respuesta(200, { diagramas: [] });
    return respuesta(404, { error: "No integras un grupo con ese identificador." });
  });
});
afterEach(() => vi.restoreAllMocks());

function montar(ruta: string) {
  return render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/*" element={<App />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("HU-16 mis grupos (cliente)", () => {
  it("lista los grupos con su avance y lo que falta para el nivel siguiente", async () => {
    montar("/estudiante/grupos");
    const enlace = await screen.findByRole("link", { name: /Sección 1/ });
    expect(enlace).toHaveAttribute("href", "/estudiante/grupos/4");
    expect(within(enlace).getByText("1 de 3 terminados")).toBeInTheDocument();
    expect(within(enlace).getByText(/Te falta 1 ejercicio para desbloquear Intermedio/)).toBeInTheDocument();
  });

  it("sin grupos explica que el docente debe agregarlo", async () => {
    grupos = [];
    montar("/estudiante/grupos");
    expect(await screen.findByRole("heading", { name: "Aún no integras ningún grupo" })).toBeInTheDocument();
  });

  it("muestra la ruta por nivel: los disponibles se abren y los bloqueados no", async () => {
    montar("/estudiante/grupos/4");
    expect(await screen.findByRole("heading", { name: "Sección 1", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Hotel/ })).toHaveAttribute("href", "/estudiante/ejercicios/2");
    expect(screen.getByText("2 retroalimentaciones")).toBeInTheDocument();
    const intermedio = screen.getByRole("region", { name: /Intermedio/ });
    expect(within(intermedio).getByText(/Bloqueado: completa Básico para desbloquearlo/)).toBeInTheDocument();
    expect(within(intermedio).getByLabelText("Clínica, bloqueado")).toBeInTheDocument();
    expect(within(intermedio).queryByRole("link")).toBeNull();
    expect(await screen.findByRole("link", { name: /Configura tu acceso a IA/ })).toHaveAttribute("href", "/acceso-ia");
  });

  it("un grupo que no integra muestra un error con la vuelta a sus grupos", async () => {
    montar("/estudiante/grupos/9");
    expect(await screen.findByRole("heading", { name: "No se pudo abrir el grupo" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a mis grupos" })).toHaveAttribute("href", "/estudiante/grupos");
  });

  it("el inicio propone continuar lo disponible y muestra los bloqueados sin enlace", async () => {
    montar("/estudiante");
    expect(await screen.findByRole("heading", { name: "Hotel" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver la ruta de Sección 1" })).toHaveAttribute("href", "/estudiante/grupos/4");
    expect(screen.getByLabelText("Clínica, bloqueado")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Clínica/ })).toBeNull();
  });
});
