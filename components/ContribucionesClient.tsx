"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { HandCoins, Plus, Search, Download, Trash2, Check, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Cabecera, Vacio } from "@/components/ui";
import BuscarPersona, { type PersonaBuscada } from "@/components/BuscarPersona";
import { MESES_CORTOS, escribirMonto, fechaCorta, gs, hoyPy, leerMonto, normalizar, traerTodo } from "@/lib/tookan";

type Aporte = {
  id_aporte: number;
  fecha: string;
  monto: number;
  observacion: string | null;
  id_persona: number;
  nombre: string;
  han: string | null;
  distrito: string | null;
  cabildo: string | null;
  region: string | null;
};

export default function ContribucionesClient() {
  const supabase = createClient();
  const hoy = hoyPy();
  const anhoActual = Number(hoy.slice(0, 4));
  const [anho, setAnho] = useState(anhoActual);
  const [aportes, setAportes] = useState<Aporte[]>([]);
  const [cargando, setCargando] = useState(true);
  const [falta, setFalta] = useState(false);
  const [q, setQ] = useState("");
  const [nuevo, setNuevo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [verTodos, setVerTodos] = useState(false);

  async function cargar() {
    try {
      const filas = await traerTodo<Aporte>((d, h) =>
        supabase.rpc("kofu_aportes", { p_desde: `${anho}-01-01`, p_hasta: `${anho}-12-31` }).range(d, h)
      );
      setAportes(filas.map((a) => ({ ...a, monto: Number(a.monto) })));
      setFalta(false);
    } catch {
      setFalta(true);
    }
    setCargando(false);
  }

  useEffect(() => {
    setCargando(true);
    cargar();
  }, [anho]); // eslint-disable-line

  const total = aportes.reduce((s, a) => s + a.monto, 0);
  const mesActual = anho === anhoActual ? Number(hoy.slice(5, 7)) : 12;
  const totalMes = aportes.filter((a) => Number(a.fecha.slice(5, 7)) === mesActual).reduce((s, a) => s + a.monto, 0);
  const personas = new Set(aportes.map((a) => a.id_persona)).size;

  const porMes = useMemo(() => {
    const m = Array(12).fill(0);
    for (const a of aportes) m[Number(a.fecha.slice(5, 7)) - 1] += a.monto;
    return m as number[];
  }, [aportes]);
  const maxMes = Math.max(1, ...porMes);

  const porCabildo = useMemo(() => {
    const m = new Map<string, { total: number; personas: Set<number> }>();
    for (const a of aportes) {
      const k = a.cabildo ?? "Sin cabildo";
      if (!m.has(k)) m.set(k, { total: 0, personas: new Set() });
      m.get(k)!.total += a.monto;
      m.get(k)!.personas.add(a.id_persona);
    }
    return Array.from(m.entries()).map(([cabildo, v]) => ({ cabildo, total: v.total, personas: v.personas.size })).sort((a, b) => b.total - a.total);
  }, [aportes]);
  const maxCab = Math.max(1, ...porCabildo.map((c) => c.total));

  const filtrados = useMemo(() => {
    const t = normalizar(q.trim());
    if (!t) return aportes;
    return aportes.filter((a) => normalizar(`${a.nombre} ${a.han ?? ""} ${a.cabildo ?? ""}`).includes(t));
  }, [q, aportes]);
  const visibles = verTodos ? filtrados : filtrados.slice(0, 20);

  async function borrar(a: Aporte) {
    if (!confirm(`¿Borrar el aporte de ${gs(a.monto)} de ${a.nombre} (${fechaCorta(a.fecha)})?`)) return;
    const { error } = await supabase.from("kofu_aporte").delete().eq("id_aporte", a.id_aporte);
    if (error) return alert("No se pudo borrar: " + error.message);
    setMsg("Aporte borrado.");
    cargar();
  }

  async function descargar() {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.json_to_sheet(
      aportes.map((a) => ({
        Fecha: a.fecha, Persona: a.nombre, Han: a.han ?? "", Distrito: a.distrito ?? "", Cabildo: a.cabildo ?? "",
        Región: a.region ?? "", Monto: a.monto, Observación: a.observacion ?? "",
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Kofu ${anho}`);
    XLSX.writeFile(wb, `kofu_${anho}.xlsx`);
  }

  return (
    <div>
      <Cabecera
        titulo="Contribuciones"
        subtitulo={`Aportes de kofu · ${anho}`}
        accion={
          <button onClick={() => { setNuevo(true); setMsg(null); }} aria-label="Registrar aporte" className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-marca shadow-flotante">
            <Plus size={24} strokeWidth={3} />
          </button>
        }
      >
        <div className="flex items-center gap-2">
          {[anhoActual, anhoActual - 1].map((y) => (
            <button key={y} onClick={() => setAnho(y)} className={`rounded-full px-4 py-1.5 text-sm font-extrabold ${anho === y ? "bg-white text-marca" : "bg-white/20 text-white backdrop-blur-sm"}`}>
              {y}
            </button>
          ))}
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-white/85"><Lock size={13} /> Solo administración y contribuciones</span>
        </div>
      </Cabecera>

      {msg && <p className="mb-4 rounded-2xl bg-estado-activoBg px-4 py-3 text-sm font-bold text-estado-activo">{msg}</p>}

      {nuevo && (
        <div className="mb-5">
          <NuevoAporte
            onListo={(ok) => {
              setNuevo(false);
              if (ok) { setMsg(ok); cargar(); }
            }}
          />
        </div>
      )}

      {cargando ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="card h-24 animate-pulse" />)}</div>
          <div className="card h-48 animate-pulse" />
        </div>
      ) : falta ? (
        <Vacio icono={<HandCoins size={30} />} titulo="Falta preparar la base" texto="Hay que correr el script tookan_05_kofu_seikyo.sql en Supabase." />
      ) : (
        <div className="space-y-5">
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="card col-span-2 p-4 lg:col-span-1">
              <div className="font-display text-[1.9rem] font-extrabold leading-none text-marca">{gs(total)}</div>
              <div className="mt-1.5 text-[13px] font-bold text-tinta-suave">Total {anho}</div>
            </div>
            <div className="card p-4">
              <div className="whitespace-nowrap font-display text-[1.3rem] font-extrabold leading-none sm:text-[1.5rem]">{gs(totalMes)}</div>
              <div className="mt-1.5 text-[13px] font-bold text-tinta-suave">{MESES_CORTOS[mesActual - 1]} {anho}</div>
            </div>
            <div className="card p-4">
              <div className="font-display text-[1.9rem] font-extrabold leading-none">{personas.toLocaleString("es-PY")}</div>
              <div className="mt-1.5 text-[13px] font-bold text-tinta-suave">Personas aportaron</div>
            </div>
            <div className="card p-4">
              <div className="font-display text-[1.9rem] font-extrabold leading-none">{aportes.length.toLocaleString("es-PY")}</div>
              <div className="mt-1.5 text-[13px] font-bold text-tinta-suave">Aportes registrados</div>
            </div>
          </section>

          {aportes.length === 0 ? (
            <Vacio
              icono={<HandCoins size={30} />}
              titulo={`Sin aportes en ${anho}`}
              texto="Registrá el primer aporte con el botón +. También se puede cargar desde la ficha de cada persona."
            />
          ) : (
            <>
              <div className="grid gap-5 lg:grid-cols-2">
                <section className="card p-5">
                  <h2 className="subtitulo">Por mes</h2>
                  <div className="mt-4 flex h-44 items-end gap-1.5">
                    {porMes.map((v, i) => (
                      <div key={i} className="flex h-full flex-1 flex-col items-center gap-1">
                        <div className="flex w-full flex-1 items-end">
                          <div
                            title={gs(v)}
                            className={`w-full rounded-lg ${i === mesActual - 1 ? "bg-sol" : "bg-marca-100"}`}
                            style={{ height: v ? `${Math.max(5, (v / maxMes) * 100)}%` : "3px" }}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-tinta-tenue">{MESES_CORTOS[i]}</span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="card p-5">
                  <h2 className="subtitulo">Por cabildo</h2>
                  <div className="mt-4 space-y-3">
                    {porCabildo.map((c) => (
                      <div key={c.cabildo}>
                        <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                          <span className="truncate font-bold text-tinta-suave">{c.cabildo} <span className="text-tinta-tenue">· {c.personas}</span></span>
                          <span className="shrink-0 font-extrabold">{gs(c.total)}</span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-marca-50">
                          <div className="h-full rounded-full bg-marca" style={{ width: `${(c.total / maxCab) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <section>
                <div className="mb-2 flex items-center justify-between gap-3 px-1">
                  <h2 className="subtitulo">Aportes <span className="text-tinta-tenue">{filtrados.length}</span></h2>
                  <button onClick={descargar} className="btn-chico bg-white text-marca shadow-suave"><Download size={16} strokeWidth={2.6} /> Excel</button>
                </div>
                <div className="relative mb-3">
                  <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-tinta-tenue" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por persona, han o cabildo…" className="campo pl-11" />
                </div>
                <div className="card divide-y divide-linea overflow-hidden">
                  {visibles.map((a) => (
                    <div key={a.id_aporte} className="flex items-center gap-3 px-4 py-3">
                      <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-2xl bg-sol-suave leading-none text-marca">
                        <span className="font-display text-base font-extrabold">{Number(a.fecha.slice(8, 10))}</span>
                        <span className="text-[10px] font-extrabold uppercase">{MESES_CORTOS[Number(a.fecha.slice(5, 7)) - 1]}</span>
                      </div>
                      <Link href={`/miembros/${a.id_persona}`} className="min-w-0 flex-1">
                        <div className="truncate font-bold">{a.nombre}</div>
                        <div className="truncate text-xs font-semibold text-tinta-suave">
                          {[a.han && `Han ${a.han}`, a.cabildo].filter(Boolean).join(" · ")}
                          {a.observacion ? ` · ${a.observacion}` : ""}
                        </div>
                      </Link>
                      <span className="shrink-0 whitespace-nowrap font-extrabold">{gs(a.monto)}</span>
                      <button onClick={() => borrar(a)} aria-label="Borrar aporte" className="rounded-full p-1.5 text-tinta-tenue hover:bg-red-50 hover:text-red-600">
                        <Trash2 size={17} />
                      </button>
                    </div>
                  ))}
                  {filtrados.length === 0 && <p className="p-4 text-sm font-semibold text-tinta-suave">No hay aportes que coincidan.</p>}
                </div>
                {!verTodos && filtrados.length > 20 && (
                  <button onClick={() => setVerTodos(true)} className="btn-claro mt-3 w-full py-3">Ver los {filtrados.length} aportes</button>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// Formulario de aporte (también se usa desde la ficha, con la persona fija)
export function NuevoAporte({ persona, onListo }: { persona?: PersonaBuscada; onListo: (ok: string | null) => void }) {
  const supabase = createClient();
  const [quien, setQuien] = useState<PersonaBuscada | null>(persona ?? null);
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyPy());
  const [obs, setObs] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    setErr(null);
    if (!quien) return setErr("Elegí a la persona.");
    const m = leerMonto(monto);
    if (!m) return setErr("Escribí el monto.");
    if (!fecha) return setErr("Elegí la fecha.");
    setGuardando(true);
    const { error } = await supabase.from("kofu_aporte").insert({ id_persona: quien.id_persona, monto: m, fecha, observacion: obs.trim() || null });
    setGuardando(false);
    if (error) return setErr("No se pudo guardar: " + error.message);
    onListo(`Aporte de ${gs(m)} de ${quien.nombre} registrado ✓`);
  }

  return (
    <div className="card space-y-4 p-5">
      <h2 className="subtitulo flex items-center gap-2"><HandCoins size={20} className="text-marca" /> Registrar aporte</h2>
      {!persona && (
        <div>
          <span className="etiqueta">Persona</span>
          <BuscarPersona valor={quien} onElegir={setQuien} />
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="etiqueta">Monto (Gs.)</span>
          <input inputMode="numeric" value={monto} onChange={(e) => setMonto(escribirMonto(e.target.value))} placeholder="Ej. 100.000" className="campo font-display text-xl font-extrabold" />
        </label>
        <label className="block">
          <span className="etiqueta">Fecha</span>
          <input type="date" value={fecha} max={hoyPy()} onChange={(e) => setFecha(e.target.value)} className="campo" />
        </label>
      </div>
      <label className="block">
        <span className="etiqueta">Observación <span className="font-semibold text-tinta-tenue">(opcional)</span></span>
        <input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} placeholder="Ej. transferencia, aporte trimestral…" className="campo" />
      </label>
      {err && <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onListo(null)} className="btn-borde py-3">Cancelar</button>
        <button type="button" onClick={guardar} disabled={guardando} className="btn-sol py-3">
          <Check size={20} strokeWidth={3} /> {guardando ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
