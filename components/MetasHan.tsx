"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Target } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { hoyPy, normalizar } from "@/lib/tookan";

// Metas anuales por han. Cada campo es una columna de la tabla objetivos.
export const METAS = [
  { col: "porcentaje_participacion", vista: "meta_activos_pct", label: "Miembros activos", unidad: "%" },
  { col: "nuevo_amigo", vista: "meta_nuevos_amigos", label: "Nuevos amigos", unidad: "" },
  { col: "amigos_soka", vista: "meta_amigos_soka", label: "Amigos Soka", unidad: "" },
  { col: "membresia", vista: "meta_membresias", label: "Entregas de membresía", unidad: "" },
  { col: "gohonzon", vista: "meta_gohonzones", label: "Entregas de Gohonzon", unidad: "" },
  { col: "porcentaje_kofu", vista: "meta_kofu_pct", label: "Aportan al kofu", unidad: "%" },
  { col: "suscripciones_sekyo", vista: "meta_suscriptores", label: "Suscriptores Seikyo", unidad: "" },
  { col: "revistas_sekyo", vista: "meta_revistas", label: "Revistas Seikyo", unidad: "" },
] as const;
type Col = (typeof METAS)[number]["col"];

type Fila = { id_han: number; han: string; cabildo: string; id_objetivo: number | null } & Partial<Record<Col, number | null>>;

export default function MetasHan({ avisar }: { avisar: (ok: string | null, error: string | null) => void }) {
  const supabase = createClient();
  const anho = Number(hoyPy().slice(0, 4));
  const [filas, setFilas] = useState<Fila[]>([]);
  const [q, setQ] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [han, setHan] = useState<number | null>(null);
  const [falta, setFalta] = useState(false);

  async function cargar() {
    const [e, o] = await Promise.all([
      supabase.from("vw_estructura").select("id_han, han, cabildo"),
      supabase.from("objetivos").select("*").eq("anho", anho).is("mes", null),
    ]);
    const metas = new Map(((o.data as any[]) ?? []).map((x) => [x.id_han, x]));
    setFalta(((o.data as any[]) ?? []).length > 0 && !("porcentaje_kofu" in (o.data as any[])[0]));
    setFilas(
      ((e.data as any[]) ?? [])
        .map((x) => {
          const m = metas.get(x.id_han) ?? {};
          const f: Fila = { id_han: x.id_han, han: x.han, cabildo: x.cabildo, id_objetivo: m.id_objetivo ?? null };
          for (const d of METAS) f[d.col] = m[d.col] ?? null;
          return f;
        })
        .sort((a, b) => a.cabildo.localeCompare(b.cabildo) || a.han.localeCompare(b.han))
    );
  }

  useEffect(() => {
    cargar();
  }, []); // eslint-disable-line

  async function guardar(f: Fila, col: Col, valor: string) {
    const n = valor.trim() === "" ? null : Number(valor);
    const d = METAS.find((x) => x.col === col)!;
    if (n !== null && (!Number.isInteger(n) || n < 0 || (d.unidad === "%" && n > 100))) {
      return avisar(null, d.unidad === "%" ? "El porcentaje va de 0 a 100." : "La meta tiene que ser un número entero.");
    }
    if (n === (f[col] ?? null)) return;
    const { error } = f.id_objetivo
      ? await supabase.from("objetivos").update({ [col]: n }).eq("id_objetivo", f.id_objetivo)
      : await supabase.from("objetivos").insert({ id_han: f.id_han, anho, mes: null, [col]: n });
    if (error) {
      return avisar(null, error.message.includes("column") ? "Falta correr el script tookan_06_metas.sql en Supabase." : "No se pudo guardar la meta: " + error.message);
    }
    avisar(`Meta de ${f.han} guardada ✓`, null);
    cargar();
  }

  const t = normalizar(q.trim());
  const visibles = t ? filas.filter((f) => normalizar(`${f.han} ${f.cabildo}`).includes(t)) : filas;
  const conMeta = filas.filter((f) => METAS.some((d) => f[d.col] != null)).length;

  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Metas {anho} por han</h2>
        <button onClick={() => setAbierto((v) => !v)} className="btn-chico bg-marca-50 text-marca">{abierto ? "Cerrar" : "Ver hanes"}</button>
      </div>
      <p className="text-xs text-gray-500">
        Miembros activos y kofu van en % de los miembros del han; el resto, en cantidad. Se comparan con lo real en Estadísticas. {conMeta} de {filas.length} hanes con metas.
      </p>
      {falta && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-700">Falta correr el script <b>tookan_06_metas.sql</b> en Supabase.</p>}
      {abierto && (
        <div className="card overflow-hidden">
          <div className="border-b border-linea p-3">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar han o cabildo…" className="campo w-full" />
          </div>
          <div className="max-h-[36rem] divide-y divide-linea overflow-y-auto">
            {visibles.map((f) => {
              const open = han === f.id_han;
              const cargadas = METAS.filter((d) => f[d.col] != null).length;
              return (
                <div key={f.id_han}>
                  <button type="button" onClick={() => setHan(open ? null : f.id_han)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-marca-50/50">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-bold">{f.han}</div>
                      <div className="truncate text-xs text-tinta-suave">{f.cabildo}</div>
                    </div>
                    {cargadas > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-marca-50 px-2 py-0.5 text-xs font-extrabold text-marca">
                        <Target size={12} strokeWidth={2.8} /> {cargadas}/{METAS.length}
                      </span>
                    )}
                    <ChevronDown size={18} className={`text-tinta-tenue transition ${open ? "rotate-180" : ""}`} />
                  </button>
                  {open && (
                    <div className="grid grid-cols-2 gap-3 bg-crema/60 px-4 pb-4 pt-2 lg:grid-cols-4">
                      {METAS.map((d) => (
                        <label key={d.col} className="block">
                          <span className="mb-1 block text-xs font-bold text-tinta-suave">{d.label}</span>
                          <span className="relative block">
                            <input
                              type="number"
                              min={0}
                              max={d.unidad === "%" ? 100 : undefined}
                              inputMode="numeric"
                              defaultValue={f[d.col] ?? ""}
                              onBlur={(e) => guardar(f, d.col, e.target.value)}
                              className={`campo w-full text-right ${d.unidad ? "pr-9" : ""}`}
                            />
                            {d.unidad && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-tinta-tenue">{d.unidad}</span>}
                          </span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
