import type { ReactNode } from "react";

/** Fila que ocupa todo el ancho de una tabla con un mensaje: listado vacío o sin coincidencias. */
export function FilaMensaje({ columnas, children }: { columnas: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={columnas} className="px-5 py-12 text-center text-tinta-3">
        {children}
      </td>
    </tr>
  );
}
