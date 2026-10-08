import type { DiagramaResumen, EjercicioResumen, GrupoResumen } from "@der/shared";
import { Command } from "cmdk";
import { CornerDownLeft, FileText, House, KeyRound, LogOut, Monitor, Moon, Plus, Search, Shapes, Sparkles, Sun, UserRound, UsersRound } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/cliente";
import { useSesion } from "../estado/sesion";
import { useTema } from "../estado/tema";
import { useComandosRegistrados, type Comando } from "./Comandos";

const ICONO = "h-4 w-4 shrink-0 text-tinta-3";

/** Quita tildes para que buscar "relacion" encuentre "Relación". */
const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "");

interface Reciente {
  id: string;
  texto: string;
  detalle: string;
  a: string;
}

/**
 * Paleta de comandos: Ctrl+K (o Cmd+K) desde cualquier vista con sesión.
 * Navegar, abrir algo reciente, crear, cambiar el tema y, dentro del
 * diagramador, sus propias acciones.
 */
export function PaletaComandos({ abierta, onCambio }: { abierta: boolean; onCambio: (abierta: boolean) => void }) {
  const usuario = useSesion((s) => s.usuario)!;
  const salir = useSesion((s) => s.salir);
  const fijarTema = useTema((s) => s.fijar);
  const navegar = useNavigate();
  const registrados = useComandosRegistrados();
  const [recientes, setRecientes] = useState<Reciente[] | null>(null);
  const esDocente = usuario.rol === "docente";

  // Ctrl+K abre y cierra la paleta desde cualquier lugar.
  useEffect(() => {
    function alPresionar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onCambio(!abierta);
      }
    }
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [abierta, onCambio]);

  // Lo reciente se pide al abrir, para que esté al día.
  useEffect(() => {
    if (!abierta) return;
    let vigente = true;
    const pedir = esDocente
      ? Promise.all([api<{ ejercicios: EjercicioResumen[] }>("/ejercicios"), api<{ grupos: GrupoResumen[] }>("/grupos")]).then(([e, g]) => [
          ...e.ejercicios.slice(0, 6).map((x) => ({ id: `ej-${x.id}`, texto: x.titulo, detalle: "Ejercicio", a: `/docente/ejercicios/${x.id}` })),
          ...g.grupos.slice(0, 4).map((x) => ({ id: `gr-${x.id}`, texto: x.nombre, detalle: "Grupo", a: `/docente/grupos/${x.id}` })),
        ])
      : api<{ diagramas: DiagramaResumen[] }>("/diagramas").then((r) =>
          r.diagramas.slice(0, 8).map((x) => ({ id: `di-${x.id}`, texto: x.titulo, detalle: "Práctica libre", a: `/estudiante/practica/${x.id}` })),
        );
    pedir.then((lista) => vigente && setRecientes(lista)).catch(() => vigente && setRecientes([]));
    return () => {
      vigente = false;
    };
  }, [abierta, esDocente]);

  const propios = useMemo<Comando[]>(() => {
    const ir = (a: string) => () => navegar(a);
    const navegacion: Comando[] = esDocente
      ? [
          { id: "ir-inicio", grupo: "Ir a", texto: "Inicio", icono: <House className={ICONO} />, ejecutar: ir("/docente") },
          { id: "ir-ejercicios", grupo: "Ir a", texto: "Ejercicios", icono: <FileText className={ICONO} />, ejecutar: ir("/docente/ejercicios") },
          { id: "ir-grupos", grupo: "Ir a", texto: "Grupos", icono: <UsersRound className={ICONO} />, ejecutar: ir("/docente/grupos") },
          { id: "ir-cuentas", grupo: "Ir a", texto: "Cuentas de estudiante", icono: <KeyRound className={ICONO} />, ejecutar: ir("/docente/cuentas") },
        ]
      : [
          { id: "ir-inicio", grupo: "Ir a", texto: "Inicio", icono: <House className={ICONO} />, ejecutar: ir("/estudiante") },
          { id: "ir-ejercicios", grupo: "Ir a", texto: "Ejercicios", palabras: "resolver", icono: <FileText className={ICONO} />, ejecutar: ir("/estudiante/ejercicios") },
          { id: "ir-grupos", grupo: "Ir a", texto: "Mis grupos", icono: <UsersRound className={ICONO} />, ejecutar: ir("/estudiante/grupos") },
          { id: "ir-practica", grupo: "Ir a", texto: "Práctica libre", icono: <Shapes className={ICONO} />, ejecutar: ir("/estudiante/practica") },
        ];
    const cuenta: Comando[] = [
      { id: "ir-ia", grupo: "Ir a", texto: "Acceso a IA", icono: <Sparkles className={ICONO} />, ejecutar: ir("/acceso-ia") },
      { id: "ir-perfil", grupo: "Ir a", texto: "Perfil", icono: <UserRound className={ICONO} />, ejecutar: ir("/perfil") },
    ];
    const crear: Comando[] = esDocente
      ? [
          { id: "nuevo-ejercicio", grupo: "Acciones", texto: "Nuevo ejercicio", icono: <Plus className={ICONO} />, ejecutar: () => navegar("/docente/ejercicios", { state: { crear: true } }) },
          { id: "nuevo-grupo", grupo: "Acciones", texto: "Nuevo grupo", icono: <Plus className={ICONO} />, ejecutar: () => navegar("/docente/grupos", { state: { crear: true } }) },
        ]
      : [{ id: "nuevo-diagrama", grupo: "Acciones", texto: "Nuevo diagrama de práctica", icono: <Plus className={ICONO} />, ejecutar: () => navegar("/estudiante/practica", { state: { crear: true } }) }];
    const tema: Comando[] = [
      { id: "tema-claro", grupo: "Acciones", texto: "Tema claro", palabras: "apariencia luz", icono: <Sun className={ICONO} />, ejecutar: () => fijarTema("claro") },
      { id: "tema-oscuro", grupo: "Acciones", texto: "Tema oscuro", palabras: "apariencia noche", icono: <Moon className={ICONO} />, ejecutar: () => fijarTema("oscuro") },
      { id: "tema-sistema", grupo: "Acciones", texto: "Tema del sistema", palabras: "apariencia automático", icono: <Monitor className={ICONO} />, ejecutar: () => fijarTema("sistema") },
      {
        id: "salir",
        grupo: "Acciones",
        texto: "Cerrar sesión",
        palabras: "salir",
        icono: <LogOut className={ICONO} />,
        ejecutar: () => void salir().then(() => navegar("/login", { replace: true })),
      },
    ];
    return [...navegacion, ...cuenta, ...crear, ...tema];
  }, [esDocente, navegar, fijarTema, salir]);

  // Los comandos de la vista actual (el diagramador) van primero: son los más probables.
  const grupos = useMemo(() => {
    const todos = [...registrados, ...propios];
    const orden: string[] = [];
    const porGrupo = new Map<string, Comando[]>();
    for (const c of todos) {
      if (!porGrupo.has(c.grupo)) {
        porGrupo.set(c.grupo, []);
        orden.push(c.grupo);
      }
      porGrupo.get(c.grupo)!.push(c);
    }
    return orden.map((g) => [g, porGrupo.get(g)!] as const);
  }, [registrados, propios]);

  function elegir(accion: () => void) {
    onCambio(false);
    // Tras cerrar, para que el foco vuelva antes de que la acción lo mueva.
    requestAnimationFrame(accion);
  }

  return (
    <Command.Dialog
      open={abierta}
      onOpenChange={onCambio}
      label="Paleta de comandos"
      loop
      overlayClassName="velo fixed inset-0 z-50 bg-velo backdrop-blur-[2px]"
      contentClassName="emerger fixed left-1/2 top-[16vh] z-50 w-[min(640px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-xl border border-linea bg-superficie shadow-[var(--sombra-dialogo)]"
    >
      <Dialog.Title className="sr-only">Paleta de comandos</Dialog.Title>
      <div className="flex items-center gap-3 border-b border-linea px-4">
        <Search aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-tinta-3" strokeWidth={1.75} />
        <Command.Input placeholder="Busca una vista, un diagrama o una acción…" className="h-[52px] w-full bg-transparent text-[15px] text-tinta outline-none placeholder:text-tinta-3" />
        <kbd className="shrink-0 rounded border border-linea bg-superficie-2 px-1.5 font-mono text-[11px] leading-5 text-tinta-3">Esc</kbd>
      </div>
      <Command.List className="paleta-lista max-h-[min(400px,55vh)] overflow-y-auto overscroll-contain p-2">
        <Command.Empty className="px-3 py-10 text-center text-[13.5px] text-tinta-3">No hay resultados para esa búsqueda.</Command.Empty>
        {grupos.map(([grupo, comandos]) => (
          <Command.Group key={grupo} heading={grupo}>
            {comandos.map((c) => (
              <Opcion key={c.id} valor={`${c.texto} ${sinTildes(c.texto)} ${c.palabras ?? ""}`} icono={c.icono} atajo={c.atajo} onElegir={() => elegir(c.ejecutar)}>
                {c.texto}
              </Opcion>
            ))}
          </Command.Group>
        ))}
        {recientes && recientes.length ? (
          <Command.Group heading="Recientes">
            {recientes.map((r) => (
              <Opcion
                key={r.id}
                valor={`${r.texto} ${sinTildes(r.texto)} ${r.detalle} ${r.id}`}
                icono={r.detalle === "Grupo" ? <UsersRound className={ICONO} /> : r.detalle === "Ejercicio" ? <FileText className={ICONO} /> : <Shapes className={ICONO} />}
                detalle={r.detalle}
                onElegir={() => elegir(() => navegar(r.a, { state: { titulo: r.texto } }))}
              >
                {r.texto}
              </Opcion>
            ))}
          </Command.Group>
        ) : null}
      </Command.List>
      <div className="flex items-center gap-4 border-t border-linea px-4 py-2 text-[11.5px] text-tinta-3">
        <span className="inline-flex items-center gap-1.5">
          <kbd className="rounded border border-linea bg-superficie-2 px-1 font-mono text-[10.5px]">↑↓</kbd> moverse
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CornerDownLeft aria-hidden="true" className="h-3 w-3" strokeWidth={2} /> elegir
        </span>
        <span className="ml-auto">Ctrl K para abrir o cerrar</span>
      </div>
    </Command.Dialog>
  );
}

function Opcion({ valor, icono, atajo, detalle, onElegir, children }: { valor: string; icono?: ReactNode; atajo?: string; detalle?: string; onElegir: () => void; children: ReactNode }) {
  return (
    <Command.Item
      value={valor}
      onSelect={onElegir}
      className="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-[13.5px] text-tinta transition-colors data-[selected=true]:bg-superficie-2"
    >
      {icono}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {detalle ? <span className="text-[12px] text-tinta-3">{detalle}</span> : null}
      {atajo ? <kbd className="rounded border border-linea bg-superficie-2 px-1.5 font-mono text-[11px] leading-5 text-tinta-2">{atajo}</kbd> : null}
    </Command.Item>
  );
}
