import { domMax, LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * Proveedores de presentación comunes a toda la aplicación. Motion respeta la
 * preferencia de movimiento reducido del sistema y carga solo las funciones
 * que se usan.
 */
export function Proveedores({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
