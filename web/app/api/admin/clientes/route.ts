import { NextResponse } from "next/server";
import { clienteConSesion } from "@/lib/supabase/servidor";

// Descarga de la lista de clientes (Excel/CSV). Solo la administradora: la base lo verifica con exigir_admin().
interface Fila { correo: string; nombre: string | null; mascotas: string | null; registro: string; llego_por: string; estado: string; plan: string | null; acepta_novedades: boolean; ultimo_ingreso: string | null }

const celda = (v: unknown) => {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // que Excel no lo tome como fórmula
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const dia = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-CL", { timeZone: "America/Santiago" }) : "");

export async function GET() {
  const supabase = await clienteConSesion();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });

  const { data, error } = await supabase.rpc("admin_exportar_clientes");
  if (error) {
    if (error.code === "42501") return NextResponse.json({ error: "no autorizado" }, { status: 403 });
    console.error("admin_exportar_clientes", error.code, error.message);
    return NextResponse.json({ error: "No pudimos armar la lista." }, { status: 500 });
  }
  const cab = ["Correo", "Nombre", "Perros", "Fecha de registro", "Llegó por", "Estado", "Plan", "Acepta novedades", "Último ingreso"];
  const filas = ((data ?? []) as Fila[]).map((f) => [f.correo, f.nombre, f.mascotas, dia(f.registro), f.llego_por, f.estado, f.plan, f.acepta_novedades ? "Sí" : "No", dia(f.ultimo_ingreso)].map(celda).join(";"));
  const csv = "\uFEFF" + [cab.join(";"), ...filas].join("\r\n");
  const hoy = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="clientes-kopeet-${hoy}.csv"`,
    "Cache-Control": "no-store",
  } });
}
