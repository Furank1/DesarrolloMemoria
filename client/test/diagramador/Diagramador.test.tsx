import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Diagramador } from "../../src/diagramador/Diagramador";
import { VARIANTES } from "../../src/diagramador/modelo";
import { GRUPOS_PALETA } from "../../src/diagramador/Paleta";

function montar() {
  return render(
    <div style={{ width: 1000, height: 700 }}>
      <Diagramador />
    </div>,
  );
}

describe("HU-06 diagramador (interfaz)", () => {
  it("con el lienzo vacío invita a empezar", () => {
    montar();
    expect(screen.getByText("Tu diagrama está vacío")).toBeInTheDocument();
    expect(screen.getByLabelText(/0 entidades · 0 relaciones · 0 atributos/)).toBeInTheDocument();
  });

  it("la paleta ofrece toda la simbología de Chen", () => {
    montar();
    const paleta = screen.getByRole("group", { name: "Elementos" });
    // Cada grupo muestra su figura principal y una flecha que despliega sus variantes.
    for (const nombre of ["Entidad fuerte", "Relación", "Atributo simple"]) expect(within(paleta).getByRole("button", { name: nombre })).toBeInTheDocument();
    for (const grupo of ["entidades", "relaciones", "atributos"]) expect(within(paleta).getByRole("button", { name: `Más ${grupo}` })).toBeInTheDocument();
    // Entre todas las variantes están las diez figuras de la notación. (Los menús no se abren aquí: en jsdom, ubicar un flotante de Radix toma decenas de segundos.)
    const ofrecidas = GRUPOS_PALETA.flatMap((g) => g.variantes.map((v) => VARIANTES[v.variante].etiqueta));
    expect(ofrecidas.sort()).toEqual(
      [
        "Entidad fuerte",
        "Entidad débil",
        "Relación",
        "Relación identificadora",
        "Atributo simple",
        "Atributo clave",
        "Clave parcial",
        "Atributo multivaluado",
        "Atributo derivado",
        "Atributo compuesto",
      ].sort(),
    );
  });

  it("agregar una entidad la deja en edición de nombre y el inspector permite volverla débil", async () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Entidad fuerte" }));
    const campo = await screen.findByRole("textbox", { name: "Nombre del elemento" });
    fireEvent.change(campo, { target: { value: "Socio" } });
    fireEvent.keyDown(campo, { key: "Enter" });

    const inspector = screen.getByRole("complementary", { name: "Propiedades" });
    expect(within(inspector).getByLabelText("Nombre")).toHaveValue("Socio");
    const debil = within(inspector).getByRole("button", { name: "Débil" });
    fireEvent.click(debil);
    expect(debil).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText(/1 entidad · 0 relaciones · 0 atributos/)).toBeInTheDocument();
  });

  it("el nombre de un elemento nuevo recibe el foco aunque el nodo tarde en mostrarse", async () => {
    // En el navegador React Flow oculta el nodo hasta medirlo, y un campo
    // oculto ignora focus(). Se simula haciendo que los primeros intentos fallen.
    const focusOriginal = HTMLInputElement.prototype.focus;
    let fallos = 2;
    const espia = vi.spyOn(HTMLInputElement.prototype, "focus").mockImplementation(function (this: HTMLInputElement, opciones?: FocusOptions) {
      if (this.getAttribute("aria-label") === "Nombre del elemento" && fallos > 0) {
        fallos--;
        return;
      }
      focusOriginal.call(this, opciones);
    });
    try {
      montar();
      fireEvent.keyDown(document, { key: "e" });
      const campo = await screen.findByRole("textbox", { name: "Nombre del elemento" });
      await waitFor(() => expect(campo).toHaveFocus());
      expect(fallos).toBe(0);
    } finally {
      espia.mockRestore();
    }
  });

  it("los atajos agregan elementos conectados a la selección", async () => {
    montar();
    fireEvent.keyDown(document, { key: "e" });
    const campo = await screen.findByRole("textbox", { name: "Nombre del elemento" });
    fireEvent.keyDown(campo, { key: "Enter" });
    fireEvent.keyDown(document, { key: "a" });
    const campoAtributo = await screen.findByRole("textbox", { name: "Nombre del elemento" });
    fireEvent.keyDown(campoAtributo, { key: "Enter" });
    fireEvent.keyDown(document, { key: "a" });
    expect(screen.getByLabelText(/1 entidad · 0 relaciones · 2 atributos/)).toBeInTheDocument();
    // La entidad sigue seleccionada y sus atributos aparecen en el resumen.
    const inspector = screen.getByRole("complementary", { name: "Propiedades" });
    expect(within(inspector).getByText("atributo y atributo 2")).toBeInTheDocument();
  });

  it("un clic en la flecha de una entidad crea una relación conectada en esa dirección", async () => {
    const onCambio = vi.fn();
    render(
      <div style={{ width: 1000, height: 700 }}>
        <Diagramador onCambio={onCambio} />
      </div>,
    );
    fireEvent.keyDown(document, { key: "e" });
    fireEvent.keyDown(await screen.findByRole("textbox", { name: "Nombre del elemento" }), { key: "Enter" });

    fireEvent.click(screen.getByLabelText("Agregar relación hacia la derecha"));
    expect(screen.getByLabelText(/1 entidad · 1 relación · 0 atributos/)).toBeInTheDocument();
    const doc = onCambio.mock.lastCall![0];
    const entidad = doc.nodos.find((n: { tipo: string }) => n.tipo === "entidad");
    const relacion = doc.nodos.find((n: { tipo: string }) => n.tipo === "relacion");
    expect(relacion.x).toBeGreaterThan(entidad.x);
    expect(relacion.y).toBe(entidad.y);
    expect(doc.aristas[0]).toMatchObject({ relacion: relacion.id, entidad: entidad.id, anclaEntidad: { x: 1, y: 0.5 }, anclaRelacion: { x: 0, y: 0.5 } });
  });

  it("las flechas de un atributo solo conectan: un clic no crea nada", async () => {
    montar();
    fireEvent.keyDown(document, { key: "a" });
    fireEvent.keyDown(await screen.findByRole("textbox", { name: "Nombre del elemento" }), { key: "Enter" });
    const flecha = screen.getByLabelText("Conectar desde arriba");
    fireEvent.pointerEnter(flecha);
    fireEvent.click(flecha);
    expect(screen.getByLabelText(/0 entidades · 0 relaciones · 1 atributo/)).toBeInTheDocument();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("HU-17 diagramador de solo lectura", () => {
  const diagrama = {
    version: 1 as const,
    nodos: [{ id: "socio", tipo: "entidad" as const, nombre: "Socio", x: 100, y: 100, debil: false }],
    aristas: [],
  };

  it("muestra el diagrama con zoom, sin paleta, deshacer ni atajos para agregar", () => {
    render(
      <div style={{ width: 1000, height: 700 }}>
        <Diagramador inicial={diagrama} soloLectura />
      </div>,
    );
    expect(screen.getByText("Socio")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Elementos" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Deshacer (Ctrl+Z)" })).toBeNull();
    expect(screen.getByRole("button", { name: "Acercar" })).toBeInTheDocument();
    fireEvent.keyDown(document.body, { key: "e" });
    expect(screen.queryByRole("textbox", { name: "Nombre del elemento" })).toBeNull();
    expect(screen.getAllByText("Socio")).toHaveLength(1);
  });
});
