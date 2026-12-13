"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, HandCoins, ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar, Cabecera, Vacio } from "@/components/ui";
import Combobox from "@/components/Combobox";
import { hoyPy } from "@/lib/tookan";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MESES_CORTOS = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export const FRECUENCIAS = [
  { v: "MENSUAL", l: "Mensual" },
  { v: "TRIMESTRAL", l: "Trimestral" },
  { v: "SEMESTRAL", l: "Semestral" },
  { v: "ANUAL", l: "Anual" },
] as const;

type Persona = { id_persona: number; nombre: string; membresia: boolean; kofu_frecuencia: string | null };

// Kofu del mes: lista del han con un tilde por persona (aportó / no aportó).
export default function KofuMesClient() {
  const supabase = createClient();
  const hoy = hoyPy();
  const [anho, setAnho] = useState(Number(hoy.slice(0, 4)));
  const [mes, setMes] = useState(Number(hoy.slice(5, 7)));
  const [hanes, setHanes] = useState<{ value: string; label: string }[]>([]);
  const [han, setHan] = useState("");
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [tildes, setTildes] = useState<Set<string>>(new Set()); // "id-mes"
  const [soloMiembros, setSoloMiembros] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [falta, setFalta] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [h, mh] = await Promise.all([
        supabase.from("vw_estructura").select("id_han, han, cabildo").order("cabildo").order("han"),
        supabase.rpc("mis_hanes"),
      ]);
      const permitidos = Array.isArray(mh.data) && (mh.data as any[]).length ? new Set((mh.data as number[]).map(Number)) : null;
      const l = (h.data ?? [])
        .filter((x: any) => !permitidos || permitidos.has(Number(x.id_han)))
        .map((x: any) => ({ value: String(x.id_han), label: `${x.han} · ${x.cabildo}` }));
      setHanes(l);
      if (l.length === 1) setHan(l[0].value);
    })();
  }, []); // eslint-disable-line

  async function cargar() {
    if (!han) return;
    setCargando(true);
    const [p, k] = await Promise.all([
      supabase.from("personas").select("id_persona, nombre, membresia, kofu_frecuencia").eq("id_han", Number(han)).eq("activo", true).order("nombre"),
      supabase.from("kofu_mes").select("id_persona, mes").eq("anho", anho),
    ]);
    if (p.error || k.error) {
      setFalta(true);
      setCargando(false);
      return;
    }
    setFalta(false);
    setPersonas((p.data as Persona[]) ?? []);
    setTildes(new Set(((k.data as any[]) ?? []).map((x) => `${x.id_persona}-${x.mes}`)));
    setCargando(false);
  }

  useEffect(() => {
    cargar();
  }, [han, anho]); // eslint-disable-line

  const lista = useMemo(() => personas.filter((p) => !soloMiembros || p.membresia), [personas, soloMiembros]);
  const aportaron = lista.filter((p) => tildes.has(`${p.id_persona}-${mes}`)).length;

  async function alternar(p: Persona) {
    setErr(null);
    const k = `${p.id_persona}-${mes}`;
    const tiene = tildes.has(k);
    // se marca en pantalla al instante y se guarda atrás
    setTildes((s) => {
      const n = new Set(s);
      tiene ? n.delete(k) : n.add(k);
      return n;
    });
    const { error } = tiene
      ? await supabase.from("kofu_mes").delete().eq("id_persona", p.id_persona).eq("anho", anho).eq("mes", mes)
      : await supabase.from("kofu_mes").insert({ id_persona: p.id_persona, anho, mes });
    if (error) {
      setErr("No se pudo guardar: " + error.message);
      cargar();
    }
  }

  function moverMes(d: number) {
    let m = mes + d, a = anho;
    if (m < 1) { m = 12; a--; }
    if (m > 12) { m = 1; a++; }
    setMes(m);
    if (a !== anho) setAnho(a);
  }

  return (
    <div>
      <Cabecera titulo="Kofu" subtitulo="Quién aportó cada mes">
        <div className="flex items-center justify-between rounded-2xl bg-white/20 p-1.5 backdrop-blur-sm">
          <button onClick={() => moverMes(-1)} aria-label="Mes anterior" className="flex h-10 w-10 items-center justify-center rounded-xl text-white hover:bg-white/20"><ChevronLeft size={22} strokeWidth={2.6} /></button>
          <span className="font-display text-xl font-extrabold text-white">{MESES[mes - 1]} {anho}</span>
          <button onClick={() => moverMes(1)} aria-label="Mes siguiente" className="flex h-10 w-10 items-center justify-center rounded-xl text-white hover:bg-white/20"><ChevronRight size={22} strokeWidth={2.6} /></button>
        </div>
      </Cabecera>

      <div className="mb-4 space-y-3">
        <Combobox value={han} onChange={setHan} options={hanes} placeholder="Elegí el han…" />
        <div className="flex gap-2">
          <button onClick={() => setSoloMiembros(true)} className={`chip ${soloMiembros ? "chip-on" : ""}`}>Miembros</button>
          <button onClick={() => setSoloMiembros(false)} className={`chip ${!soloMiembros ? "chip-on" : ""}`}>Todos</button>
        </div>
      </div>

      {err && <p className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-bold text-red-700">{err}</p>}

      {!han ? (
        <Vacio icono={<HandCoins size={30} />} titulo="Elegí un han" texto="Vas a ver la lista para marcar quién aportó en el mes." />
      ) : falta ? (
        <Vacio icono={<HandCoins size={30} />} titulo="Falta preparar la base" texto="Hay que correr el script tookan_08_kofu_mensual.sql en Supabase." />
      ) : cargando ? (
        <div className="card h-64 animate-pulse" />
      ) : lista.length === 0 ? (
        <Vacio icono={<HandCoins size={30} />} titulo="No hay personas" texto="Este han no tiene personas activas para mostrar." />
      ) : (
        <>
          <div className="mb-3 flex items-baseline justify-between px-1">
            <span className="font-bold text-tinta-suave">Aportaron en {MESES[mes - 1].toLowerCase()}</span>
            <span className="font-display text-2xl font-extrabold text-marca">{aportaron} <span className="text-base text-tinta-tenue">de {lista.length}</span></span>
          </div>
          <div className="card divide-y divide-linea overflow-hidden">
            {lista.map((p) => {
              const on = tildes.has(`${p.id_persona}-${mes}`);
              const meses = MESES_CORTOS.map((_, i) => tildes.has(`${p.id_persona}-${i + 1}`));
              return (
                <div key={p.id_persona} className="flex items-center gap-3 px-4 py-3">
                  <Link href={`/miembros/${p.id_persona}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <Avatar nombre={p.nombre} size={40} />
                    <div className="min-w-0">
                      <div className="truncate font-bold">{p.nombre}</div>
                      <div className="flex items-center gap-1.5">
                        {p.kofu_frecuencia && (
                          <span className="text-xs font-bold text-tinta-suave">{FRECUENCIAS.find((f) => f.v === p.kofu_frecuencia)?.l}</span>
                        )}
                        {/* el año de un vistazo: un puntito por mes */}
                        <span className="flex gap-[3px]" aria-hidden>
                          {meses.map((m, i) => (
                            <span key={i} className={`h-1.5 w-1.5 rounded-full ${m ? "bg-marca" : i + 1 === mes ? "bg-marca-100 ring-1 ring-marca/40" : "bg-gray-200"}`} />
                          ))}
                        </span>
                      </div>
                    </div>
                  </Link>
                  <button
                    onClick={() => alternar(p)}
                    aria-label={on ? `Quitar aporte de ${p.nombre}` : `Marcar aporte de ${p.nombre}`}
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 transition active:scale-95 ${on ? "border-marca bg-sol text-white shadow-suave" : "border-linea bg-white text-transparent"}`}
                  >
                    <Check size={24} strokeWidth={3.2} />
                  </button>
                </div>
              );
            })}
          </div>
          <p className="mt-3 px-1 text-xs font-semibold text-tinta-tenue">Cada tilde se guarda al tocarlo. Los puntitos muestran los meses del año en que aportó.</p>
        </>
      )}
    </div>
  );
}
