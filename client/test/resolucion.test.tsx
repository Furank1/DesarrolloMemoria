import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
const RESOLUCION = {
  ejercicio: { id: 2, titulo: "Clínica", minimundo: "Una clínica atiende mascotas.", dificultad: "intermedio" },
  diagrama: { id: 9, titulo: "Clínica", enunciado: "", ejercicioId: 2, contenido: { version: 1, nodos: [], aristas: [] }, actualizadoEn: "2026-10-08 12:00:00" },
  terminadoEn: null,
};

let peticiones: { metodo: string; url: string; cuerpo?: unknown }[];
let terminado: boolean;

const ejercicioDeRuta = (id: number, titulo: string, dificultad: string, estado: string) => ({
  id,
  titulo,
  dificultad,
  estado,
  actualizadoEn: null,
  retroalimentaciones: 0,
  extracto: null,
});

/** La ruta antes y después de terminar Clínica: al terminarla se abre Avanzado. */
const ruta = () => ({
  grupo: { id: 4, nombre: "Sección 1", descripcion: "" },
  niveles: [
    { nivel: "intermedio", desbloqueado: true, faltan: terminado ? 0 : 1, ejercicios: [ejercicioDeRuta(2, "Clínica", "intermedio", terminado ? "terminado" : "en-curso")] },
    { nivel: "avanzado", desbloqueado: terminado, faltan: 1, ejercicios: [ejercicioDeRuta(5, "Aerolínea", "avanzado", "sin-empezar")] },
  ],
  completados: terminado ? 1 : 0,
  total: 2,
});

beforeEach(() => {
  guardarToken("t");
  useSesion.setState({ usuario: null, cargando: true });
  useAccesoIA.setState({ acceso: null, error: null, cargando: false });
  peticiones = [];
  terminado = false;
  vi.spyOn(globalThis, "fetch").mockImplementation((entrada, init) => {
    const url = String(entrada);
    const metodo = init?.method ?? "GET";
    peticiones.push({ metodo, url, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
    if (url.endsWith("/auth/yo")) return respuesta(200, { usuario: estudiante });
    if (url.endsWith("/acceso-ia")) return respuesta(200, { acceso: { estado: "sin-configurar", proveedor: null, modelo: null, sufijo: null, verificadoEn: null, actualizadoEn: null } });
    if (url.endsWith("/resolucion/2") && metodo === "POST") return respuesta(200, RESOLUCION);
    if (url.endsWith("/resolucion/2/terminado")) {
      terminado = true;
      return respuesta(200, { terminadoEn: "2026-10-08 13:00:00" });
    }
    if (url.endsWith("/progresion")) return respuesta(200, { grupos: [ruta()] });
    if (url.endsWith("/diagramas/9")) return respuesta(200, { diagrama: RESOLUCION.diagrama });
    return respuesta(404, { error: "no" });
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

describe("HU-13 ejercicios del estudiante", () => {
  // Como en retroalimentacion.test.tsx: la vista diferida (con el diagramador) se compila aquí, con su propio
  // plazo, y no dentro del primer caso, que con toda la suite en paralelo superaba los 5 s.
  beforeAll(() => import("../src/vistas/estudiante/ResolverEjercicio"), 30_000);

  it("abre un ejercicio con su minimundo y lo marca como terminado", async () => {
    montar("/estudiante/ejercicios/2");
    expect(await screen.findByRole("heading", { name: "Clínica" })).toBeInTheDocument();
    expect(screen.getByText("Una clínica atiende mascotas.")).toBeInTheDocument();
    const interruptor = screen.getByRole("switch", { name: "Terminado" });
    expect(interruptor).toHaveAttribute("aria-checked", "false");
    fireEvent.click(interruptor);
    expect(interruptor).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(peticiones.find((p) => p.url.endsWith("/terminado"))?.cuerpo).toEqual({ terminado: true }));
  });

  it("al terminarlo avisa el nivel que se desbloqueó y ofrece el siguiente pendiente (HU-16)", async () => {
    montar("/estudiante/ejercicios/2");
    fireEvent.click(await screen.findByRole("switch", { name: "Terminado" }));
    expect(await screen.findByText("Desbloqueaste el nivel Avanzado.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Siguiente: Aerolínea/ })).toHaveAttribute("href", "/estudiante/ejercicios/5");
  });

  it("muestra un error claro si el ejercicio no está disponible", async () => {
    montar("/estudiante/ejercicios/77");
    expect(await screen.findByRole("heading", { name: "No se pudo abrir el ejercicio" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Volver a mis grupos" })).toHaveAttribute("href", "/estudiante/grupos");
  });

  it("vuelve al grupo desde cuya ruta se abrió (HU-16)", async () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: "/estudiante/ejercicios/2", state: { titulo: "Clínica", grupo: { id: 4, nombre: "Sección 1" } } }]}>
        <Routes>
          <Route path="/*" element={<App />} />
        </Routes>
      </MemoryRouter>,
    );
    // El esqueleto ya muestra el título que viaja con la navegación; el minimundo llega con el ejercicio.
    expect(await screen.findByText("Una clínica atiende mascotas.", {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sección 1" })).toHaveAttribute("href", "/estudiante/grupos/4");
  });
});
