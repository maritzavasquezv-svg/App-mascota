import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";

/** Correos con acceso de administración y plan completo (variable ADMIN_EMAILS, separados por coma). */
export function esAdmin(email?: string | null): boolean {
  const lista = (process.env.ADMIN_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return Boolean(email && lista.includes(email.toLowerCase()));
}

export interface EstadoPlan { activo: boolean; admin: boolean; estado: string | null; plan: string | null; origen: string | null; cancelada: boolean; pagoFallido: boolean; vence: string | null; prueba: boolean }

/** Días de prueba gratis sin tarjeta, contados desde que se crea la cuenta. */
export const DIAS_PRUEBA = 7;

/**
 * El plan está activo si Hotmart avisó una compra vigente, si la dueña dio acceso a mano (y no venció), si es administradora,
 * o si la cuenta es nueva y todavía está en sus 7 días de prueba gratis (sin tarjeta). La prueba es solo para cuentas
 * que nunca tuvieron una suscripción: quien canceló o pidió reembolso no vuelve a tenerla.
 */
export async function estadoPlan(supabase: SupabaseClient, user: User): Promise<EstadoPlan> {
  const admin = esAdmin(user.email);
  const { data } = await supabase.from("suscripciones").select("estado,plan,vence_en,origen,ultimo_evento").maybeSingle();
  const vencio = Boolean(data?.vence_en && new Date(data.vence_en) < new Date());
  const finPrueba = new Date(new Date(user.created_at).getTime() + DIAS_PRUEBA * 864e5);
  const prueba = !admin && !data && finPrueba > new Date();
  const estado = prueba ? "prueba" : vencio ? "vencida" : data?.estado ?? null;
  return {
    prueba,
    activo: admin || prueba || estado === "activa", admin, estado, plan: data?.plan ?? null,
    origen: data?.origen ?? null, cancelada: data?.ultimo_evento === "SUBSCRIPTION_CANCELLATION", vence: prueba ? finPrueba.toISOString() : data?.vence_en ?? null,
    // Auditoría H5: Hotmart no pudo cobrar la renovación; la base da días de gracia y la app pide actualizar la tarjeta.
    pagoFallido: estado === "activa" && ["PURCHASE_DELAYED", "PURCHASE_EXPIRED", "PURCHASE_CANCELED"].includes(data?.ultimo_evento ?? ""),
  };
}
