"use client";

import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { FRECUENCIAS } from "@/components/KofuMesClient";
import { hoyPy } from "@/lib/tookan";

const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

// Kofu de una persona sin montos: frecuencia y un tilde por mes en que aportó.
export default function KofuPersona({ personaId, editable, onCambio }: { personaId: number; editable: boolean; onCambio: () => void }) {
  const supabase = createClient();
  const hoy = hoyPy();
  const anhoHoy = Number(hoy.slice(0, 4));
  const mesHoy = Number(hoy.slice(5, 7));
  const [anho, setAnho] = useState(anhoHoy);
  const [meses, setMeses] = useState<Set<number>>(new Set());
  const [frecuencia, setFrecuencia] = useState<string | null>(null);
  const [alDia, setAlDia] = useState<boolean | null>(null);
  const [planilla, setPlanilla] = useState(false); // marcado como aportante en la planilla y sin tildes
  const [falta, setFalta] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function cargar() {
    const [m, p, k, todos] = await Promise.all([
      supabase.from("kofu_mes").select("mes").eq("id_persona", personaId).eq("anho", anho),
      supabase.from("personas").select("kofu_frecuencia, dpto_contribuciones").eq("id_persona", personaId).maybeSingle(),
      supabase.from("vw_kofu_aporta").select("al_dia, ultimo_mes").eq("id_persona", personaId).maybeSingle(),
      supabase.from("kofu_mes").select("mes", { count: "exact", head: true }).eq("id_persona", personaId),
    ]);
    if (m.error || p.error) {
      setFalta(true);
      return;
    }
    setMeses(new Set(((m.data as any[]) ?? []).map((x) => Number(x.mes))));
    setFrecuencia((p.data as any)?.kofu_frecuencia ?? null);
    setAlDia(k.error ? null : ((k.data as any)?.al_dia ?? null));
    setPlanilla(!!(p.data as any)?.dpto_contribuciones && (todos.count ?? 0) === 0);
  }

  useEffect(() => {
    cargar();
  }, [anho]); // eslint-disable-line

  async function alternar(mes: number) {
    if (!editable) return;
    setErr(null);
    const tiene = meses.has(mes);
    setMeses((s) => {
      const n = new Set(s);
      tiene ? n.delete(mes) : n.add(mes);
      return n;
    });
    const { error } = tiene
      ? await supabase.from("kofu_mes").delete().eq("id_persona", personaId).eq("anho", anho).eq("mes", mes)
      : await supabase.from("kofu_mes").insert({ id_persona: personaId, anho, mes });
    if (error) setErr("No se pudo guardar: " + error.message);
    await cargar();
    onCambio();
  }

  async function cambiarFrecuencia(v: string) {
    const nueva = frecuencia === v ? null : v;
    setFrecuencia(nueva);
    const { error } = await supabase.from("personas").update({ kofu_frecuencia: nueva }).eq("id_persona", personaId);
    if (error) setErr("No se pudo guardar: " + error.message);
    await cargar();
    onCambio();
  }

  if (falta) return <p className="mt-2 text-sm font-semibold text-tinta-suave">Falta correr el script tookan_08_kofu_mensual.sql en Supabase.</p>;

  return (
    <div className="mt-3 space-y-3">
      <div>
        <span className="mb-1.5 block text-xs font-extrabold uppercase tracking-wide text-tinta-tenue">Frecuencia</span>
        {editable ? (
          <div className="grid grid-cols-4 gap-1.5">
            {FRECUENCIAS.map((f) => (
              <button
                key={f.v}
                onClick={() => cambiarFrecuencia(f.v)}
                className={`rounded-xl border-2 py-2 text-xs font-extrabold transition ${frecuencia === f.v ? "border-marca bg-marca text-white" : "border-linea bg-white"}`}
              >
                {f.l}
              </button>
            ))}
          </div>
        ) : (
          <span className="font-bold">{FRECUENCIAS.find((f) => f.v === frecuencia)?.l ?? "Sin definir"}</span>
        )}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-extrabold uppercase tracking-wide text-tinta-tenue">Meses en que aportó</span>
          <span className="flex items-center gap-1">
            <button onClick={() => setAnho((a) => a - 1)} aria-label="Año anterior" className="rounded-lg p-1 text-tinta-suave hover:bg-crema"><ChevronLeft size={18} /></button>
            <span className="text-sm font-extrabold">{anho}</span>
            <button onClick={() => setAnho((a) => a + 1)} disabled={anho >= anhoHoy} aria-label="Año siguiente" className="rounded-lg p-1 text-tinta-suave hover:bg-crema disabled:opacity-30"><ChevronRight size={18} /></button>
          </span>
        </div>
        <div className="grid grid-cols-6 gap-1.5">
          {MESES_CORTOS.map((m, i) => {
            const on = meses.has(i + 1);
            const futuro = anho === anhoHoy && i + 1 > mesHoy;
            return (
              <button
                key={m}
                onClick={() => alternar(i + 1)}
                disabled={!editable || futuro}
                aria-label={`${m} ${anho}: ${on ? "aportó" : "no aportó"}`}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border-2 py-1.5 text-[11px] font-extrabold transition ${
                  on ? "border-marca bg-sol text-white" : futuro ? "border-dashed border-linea bg-white text-tinta-tenue opacity-50" : "border-linea bg-white text-tinta-suave"
                } ${editable && !futuro ? "active:scale-95" : "cursor-default"}`}
              >
                {m}
                <Check size={14} strokeWidth={3.2} className={on ? "" : "opacity-0"} />
              </button>
            );
          })}
        </div>
      </div>

      {alDia != null && (
        <p className={`rounded-2xl px-4 py-2.5 text-sm font-bold ${alDia ? "bg-estado-activoBg text-estado-activo" : "bg-estado-nuevoBg text-estado-nuevo"}`}>
          {alDia ? "Al día con su aporte" : "Sin aporte en su período"}
        </p>
      )}
      {planilla && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-crema px-4 py-2.5 text-sm">
          <span className="font-semibold text-tinta-suave">Figura como aportante por la planilla.</span>
          {editable && (
            <button
              onClick={async () => {
                await supabase.from("personas").update({ dpto_contribuciones: false }).eq("id_persona", personaId);
                await cargar();
                onCambio();
              }}
              className="shrink-0 font-extrabold text-marca"
            >
              Quitar
            </button>
          )}
        </div>
      )}
      {err && <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">{err}</p>}
    </div>
  );
}
