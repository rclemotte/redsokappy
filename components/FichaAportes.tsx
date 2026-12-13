"use client";

import { useEffect, useState } from "react";
import { BookOpen, HandCoins, Plus, Trash2, Check, Minus, Pencil, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { miPerfil } from "@/lib/perfil";
import { NuevoAporte } from "@/components/ContribucionesClient";
import { MESES_CORTOS, escribirMonto, fechaCorta, gs, hoyPy, leerMonto } from "@/lib/tookan";

type Suscripcion = {
  id_suscripcion: number;
  anho: number;
  cantidad: number;
  modalidad: "ANUAL" | "MENSUAL";
  inicio: string;
  pagado: number;
  corresponde: number | null;
  estado_pago: "AL_DIA" | "PENDIENTE" | "SIN_PRECIO";
};
type Pago = { id_pago: number; fecha: string; monto: number; observacion: string | null };
type Aporte = { id_aporte: number; fecha: string; monto: number; observacion: string | null };
type Persona = { id_persona: number; nombre: string; han: string | null; cabildo: string | null };

const ESTADO_PAGO = {
  AL_DIA: { label: "Al día", cls: "bg-estado-activoBg text-estado-activo" },
  PENDIENTE: { label: "Pago pendiente", cls: "bg-estado-nuevoBg text-estado-nuevo" },
  SIN_PRECIO: { label: "Falta cargar el precio", cls: "bg-gray-100 text-tinta-suave" },
};

// Paraguay Seikyo y kofu en la ficha de la persona
export default function FichaAportes({ persona, editable }: { persona: Persona; editable: boolean }) {
  const puedeEditar = editable;
  const supabase = createClient();
  const anho = Number(hoyPy().slice(0, 4));
  const [listo, setListo] = useState(false);
  const [falta, setFalta] = useState(false);
  const [sus, setSus] = useState<Suscripcion | null>(null);
  const [pagos, setPagos] = useState<Pago[]>([]);
  const [aporta, setAporta] = useState<boolean | null>(null);
  const [marcado, setMarcado] = useState(false);
  const [contrib, setContrib] = useState(false);
  const [montos, setMontos] = useState(false);
  const [aportes, setAportes] = useState<Aporte[]>([]);
  const [modo, setModo] = useState<null | "suscribir" | "editar" | "pago" | "aporte">(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function cargar() {
    const yo = await miPerfil(supabase);
    const esContrib = !!yo?.contribuciones;
    setContrib(esContrib);
    setMontos(!!yo?.kofuMontos);
    const [s, pg, k, per, ap] = await Promise.all([
      supabase.from("vw_seikyo_persona").select("*").eq("id_persona", persona.id_persona).eq("anho", anho).maybeSingle(),
      supabase.from("seikyo_pago").select("id_pago, fecha, monto, observacion").eq("id_persona", persona.id_persona).eq("anho", anho).order("fecha", { ascending: false }),
      supabase.from("vw_kofu_aporta").select("aporta").eq("id_persona", persona.id_persona).maybeSingle(),
      supabase.from("personas").select("dpto_contribuciones").eq("id_persona", persona.id_persona).maybeSingle(),
      esContrib ? supabase.rpc("kofu_persona", { p_id: persona.id_persona }) : Promise.resolve({ data: [] as any[], error: null }),
    ]);
    if (s.error || k.error) {
      setFalta(true);
      setListo(true);
      return;
    }
    setSus(s.data ? { ...(s.data as any), pagado: Number(s.data.pagado), corresponde: s.data.corresponde == null ? null : Number(s.data.corresponde) } : null);
    setPagos(((pg.data as any[]) ?? []).map((x) => ({ ...x, monto: Number(x.monto) })));
    setAporta(k.data ? !!(k.data as any).aporta : false);
    setMarcado(!!(per.data as any)?.dpto_contribuciones);
    setAportes((((ap as any).data as any[]) ?? []).map((x) => ({ ...x, monto: Number(x.monto) })));
    setListo(true);
  }

  useEffect(() => {
    cargar();
  }, []); // eslint-disable-line

  function hecho(ok: string | null) {
    setModo(null);
    if (ok) {
      setMsg(ok);
      cargar();
    }
  }

  if (!listo) return <div className="card h-40 animate-pulse" />;
  if (falta) return null; // todavía no se corrió tookan_05

  const falta$ = sus?.corresponde != null ? Math.max(0, sus.corresponde - sus.pagado) : 0;
  const totalAnho = aportes.filter((a) => a.fecha.startsWith(String(anho))).reduce((s, a) => s + a.monto, 0);

  return (
    <>
      {msg && <p className="rounded-2xl bg-estado-activoBg px-4 py-3 text-sm font-bold text-estado-activo">{msg}</p>}

      {/* ---------- Paraguay Seikyo ---------- */}
      <section className="card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="subtitulo flex items-center gap-2"><BookOpen size={20} className="text-marca" /> Paraguay Seikyo</h2>
          <span className="text-xs font-bold text-tinta-tenue">{anho}</span>
        </div>

        {modo === "suscribir" || modo === "editar" ? (
          <FormSuscripcion personaId={persona.id_persona} anho={anho} actual={modo === "editar" ? sus : null} onListo={hecho} />
        ) : !sus ? (
          <div className="mt-3">
            <p className="text-sm font-semibold text-tinta-suave">No tiene suscripción este año.</p>
            {puedeEditar && (
              <button onClick={() => { setModo("suscribir"); setMsg(null); }} className="btn-chico mt-3 bg-marca-50 text-marca">
                <Plus size={16} strokeWidth={3} /> Suscribir
              </button>
            )}
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-2xl font-extrabold">{sus.cantidad} {sus.cantidad === 1 ? "revista" : "revistas"}</span>
              <span className="rounded-full bg-crema px-2.5 py-1 text-xs font-extrabold text-tinta-suave">
                {sus.modalidad === "ANUAL" ? "Pago anual" : `Pago mensual · desde ${MESES_CORTOS[Number(sus.inicio.slice(5, 7)) - 1]}`}
              </span>
              <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${ESTADO_PAGO[sus.estado_pago].cls}`}>{ESTADO_PAGO[sus.estado_pago].label}</span>
            </div>

            {sus.corresponde != null && (
              <div>
                <div className="mb-1 flex justify-between text-sm font-bold">
                  <span className="text-tinta-suave">Pagado {gs(sus.pagado)}</span>
                  <span>{sus.modalidad === "ANUAL" ? "Total" : "Hasta este mes"} {gs(sus.corresponde)}</span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-marca-50">
                  <div className="h-full rounded-full bg-sol" style={{ width: `${sus.corresponde ? Math.min(100, (sus.pagado / sus.corresponde) * 100) : 100}%` }} />
                </div>
                {falta$ > 0 && <p className="mt-1 text-xs font-bold text-estado-nuevo">Falta {gs(falta$)}</p>}
              </div>
            )}

            {pagos.length > 0 && (
              <div className="divide-y divide-linea rounded-2xl bg-crema px-4">
                {pagos.map((p) => (
                  <div key={p.id_pago} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="font-semibold text-tinta-suave">{fechaCorta(p.fecha)}{p.observacion ? ` · ${p.observacion}` : ""}</span>
                    <span className="flex items-center gap-2">
                      <span className="whitespace-nowrap font-extrabold">{gs(p.monto)}</span>
                      {puedeEditar && (
                        <button
                          aria-label="Borrar pago"
                          onClick={async () => {
                            if (!confirm(`¿Borrar el pago de ${gs(p.monto)}?`)) return;
                            await supabase.from("seikyo_pago").delete().eq("id_pago", p.id_pago);
                            setMsg("Pago borrado.");
                            cargar();
                          }}
                          className="rounded-full p-1 text-tinta-tenue hover:text-red-600"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {modo === "pago" ? (
              <FormMonto
                titulo="Pago de la revista"
                inicial={falta$ || null}
                onCancelar={() => setModo(null)}
                onGuardar={async (monto, fecha, obs) => {
                  const { error } = await supabase.from("seikyo_pago").insert({ id_persona: persona.id_persona, anho, monto, fecha, observacion: obs });
                  if (error) return error.message;
                  hecho(`Pago de ${gs(monto)} registrado ✓`);
                  return null;
                }}
              />
            ) : (
              puedeEditar && (
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => { setModo("pago"); setMsg(null); }} className="btn-chico bg-sol text-white"><Plus size={16} strokeWidth={3} /> Registrar pago</button>
                  <button onClick={() => { setModo("editar"); setMsg(null); }} className="btn-chico bg-marca-50 text-marca"><Pencil size={15} strokeWidth={2.6} /> Cambiar</button>
                </div>
              )
            )}
          </div>
        )}
      </section>

      {/* ---------- Kofu ---------- */}
      <section className="card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="subtitulo flex items-center gap-2"><HandCoins size={20} className="text-marca" /> Kofu</h2>
          <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${aporta ? "bg-estado-activoBg text-estado-activo" : "bg-gray-100 text-tinta-suave"}`}>
            {aporta ? "Aporta" : "No aporta"}
          </span>
        </div>

        {!montos ? (
          editable && (
            <div className="mt-3">
              <button
                onClick={async () => {
                  const { error } = await supabase.from("personas").update({ dpto_contribuciones: !marcado }).eq("id_persona", persona.id_persona);
                  if (error) return setMsg("No se pudo guardar: " + error.message);
                  setMsg(!marcado ? "Marcada como aportante del kofu ✓" : "Marcada como que no aporta ✓");
                  cargar();
                }}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition ${marcado ? "border-marca bg-white" : "border-linea bg-white/70"}`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 ${marcado ? "border-marca bg-marca text-white" : "border-linea"}`}>
                  {marcado && <Check size={16} strokeWidth={3} />}
                </span>
                <span>
                  <span className="block text-sm font-extrabold">Aporta al kofu</span>
                  <span className="block text-xs font-semibold text-tinta-suave">Se guarda al tocar</span>
                </span>
              </button>
            </div>
          )
        ) : !contrib ? (
          <p className="mt-2 text-sm font-semibold text-tinta-suave">Los montos los ve solo administración y contribuciones.</p>
        ) : (
          <div className="mt-3 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-tinta-suave">Aportado en {anho}</span>
              <span className="font-display text-2xl font-extrabold text-marca">{gs(totalAnho)}</span>
            </div>
            {aportes.length > 0 && (
              <div className="divide-y divide-linea rounded-2xl bg-crema px-4">
                {aportes.slice(0, 8).map((a) => (
                  <div key={a.id_aporte} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="font-semibold text-tinta-suave">{fechaCorta(a.fecha)}{a.observacion ? ` · ${a.observacion}` : ""}</span>
                    <span className="flex items-center gap-2">
                      <span className="whitespace-nowrap font-extrabold">{gs(a.monto)}</span>
                      {editable && (
                      <button
                        aria-label="Borrar aporte"
                        onClick={async () => {
                          if (!confirm(`¿Borrar el aporte de ${gs(a.monto)}?`)) return;
                          await supabase.from("kofu_aporte").delete().eq("id_aporte", a.id_aporte);
                          setMsg("Aporte borrado.");
                          cargar();
                        }}
                        className="rounded-full p-1 text-tinta-tenue hover:text-red-600"
                      >
                        <Trash2 size={15} />
                      </button>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {!editable ? null : modo === "aporte" ? (
              <NuevoAporte persona={persona} onListo={hecho} />
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => { setModo("aporte"); setMsg(null); }} className="btn-chico bg-sol text-white"><Plus size={16} strokeWidth={3} /> Registrar aporte</button>
                <button
                  onClick={async () => {
                    await supabase.from("personas").update({ dpto_contribuciones: !marcado }).eq("id_persona", persona.id_persona);
                    cargar();
                  }}
                  className={`btn-chico ${marcado ? "bg-estado-activoBg text-estado-activo" : "bg-marca-50 text-marca"}`}
                >
                  {marcado ? <Check size={16} strokeWidth={3} /> : <Plus size={16} strokeWidth={3} />} Aportante habitual
                </button>
              </div>
            )}
            <p className="flex items-center gap-1 text-xs font-semibold text-tinta-tenue"><Lock size={12} /> Los responsables ven solo si aporta o no, sin montos.</p>
          </div>
        )}
      </section>
    </>
  );
}

function FormSuscripcion({ personaId, anho, actual, onListo }: { personaId: number; anho: number; actual: Suscripcion | null; onListo: (ok: string | null) => void }) {
  const supabase = createClient();
  const [cantidad, setCantidad] = useState(actual?.cantidad ?? 1);
  const [modalidad, setModalidad] = useState<"ANUAL" | "MENSUAL">(actual?.modalidad ?? "ANUAL");
  const mesHoy = Number(hoyPy().slice(5, 7));
  const [desde, setDesde] = useState(actual ? Number(actual.inicio.slice(5, 7)) : mesHoy);
  const [err, setErr] = useState<string | null>(null);

  async function guardar() {
    setErr(null);
    const fila = {
      cantidad,
      modalidad,
      fecha_inicio: `${anho}-${String(modalidad === "MENSUAL" ? desde : 1).padStart(2, "0")}-01`,
    };
    let error;
    if (actual) {
      ({ error } = await supabase.from("suscripciones").update(fila).eq("id_suscripcion", actual.id_suscripcion));
    } else {
      const { data: tipo } = await supabase.from("tipo_suscripciones").select("id_tipo_suscripcion").eq("suscripcion", "PARAGUAY SEIKYO").single();
      if (!tipo) return setErr("Falta el tipo de suscripción Paraguay Seikyo.");
      ({ error } = await supabase.from("suscripciones").insert({ ...fila, id_persona: personaId, anho, id_tipo_suscripcion: tipo.id_tipo_suscripcion }));
    }
    if (error) return setErr("No se pudo guardar: " + error.message);
    onListo(actual ? "Suscripción actualizada ✓" : "Suscripción registrada ✓");
  }

  async function quitar() {
    if (!actual || !confirm("¿Quitar la suscripción de este año? Los pagos registrados quedan.")) return;
    const { error } = await supabase.from("suscripciones").delete().eq("id_suscripcion", actual.id_suscripcion);
    if (error) return setErr(error.message);
    onListo("Suscripción quitada.");
  }

  return (
    <div className="mt-3 space-y-4 rounded-2xl border-2 border-marca-100 p-4">
      <div>
        <span className="etiqueta">Cantidad de revistas</span>
        <div className="flex items-center gap-3">
          <button type="button" aria-label="Menos" onClick={() => setCantidad((c) => Math.max(1, c - 1))} className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marca-50 text-marca"><Minus size={20} strokeWidth={3} /></button>
          <span className="w-10 text-center font-display text-3xl font-extrabold">{cantidad}</span>
          <button type="button" aria-label="Más" onClick={() => setCantidad((c) => Math.min(99, c + 1))} className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marca-50 text-marca"><Plus size={20} strokeWidth={3} /></button>
        </div>
      </div>
      <div>
        <span className="etiqueta">Cómo paga</span>
        <div className="grid grid-cols-2 gap-2">
          {(["ANUAL", "MENSUAL"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setModalidad(m)} className={`rounded-2xl border-2 py-3 font-extrabold transition ${modalidad === m ? "border-marca bg-marca text-white" : "border-linea bg-white"}`}>
              {m === "ANUAL" ? "Anual" : "Mensual"}
            </button>
          ))}
        </div>
      </div>
      {modalidad === "MENSUAL" && (
        <div>
          <span className="etiqueta">Desde el mes</span>
          <div className="sin-scroll flex gap-2 overflow-x-auto pb-1">
            {MESES_CORTOS.map((m, i) => (
              <button key={m} type="button" onClick={() => setDesde(i + 1)} className={`chip ${desde === i + 1 ? "chip-on" : ""}`}>{m}</button>
            ))}
          </div>
        </div>
      )}
      {err && <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => onListo(null)} className="btn-borde py-2.5">Cancelar</button>
        <button type="button" onClick={guardar} className="btn-sol py-2.5"><Check size={18} strokeWidth={3} /> Guardar</button>
      </div>
      {actual && (
        <button type="button" onClick={quitar} className="w-full text-center text-sm font-bold text-red-600">Quitar suscripción</button>
      )}
    </div>
  );
}

function FormMonto({
  titulo,
  inicial,
  onCancelar,
  onGuardar,
}: {
  titulo: string;
  inicial: number | null;
  onCancelar: () => void;
  onGuardar: (monto: number, fecha: string, obs: string | null) => Promise<string | null>;
}) {
  const [monto, setMonto] = useState(inicial ? inicial.toLocaleString("es-PY") : "");
  const [fecha, setFecha] = useState(hoyPy());
  const [obs, setObs] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  return (
    <div className="space-y-3 rounded-2xl border-2 border-marca-100 p-4">
      <p className="font-bold">{titulo}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="etiqueta">Monto (Gs.)</span>
          <input inputMode="numeric" value={monto} onChange={(e) => setMonto(escribirMonto(e.target.value))} placeholder="Ej. 60.000" className="campo font-display text-lg font-extrabold" />
        </label>
        <label className="block">
          <span className="etiqueta">Fecha</span>
          <input type="date" value={fecha} max={hoyPy()} onChange={(e) => setFecha(e.target.value)} className="campo" />
        </label>
      </div>
      <input value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} placeholder="Observación (opcional)" className="campo" />
      {err && <p className="rounded-2xl bg-red-50 px-4 py-2.5 text-sm font-bold text-red-700">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancelar} className="btn-borde py-2.5">Cancelar</button>
        <button
          type="button"
          disabled={guardando}
          onClick={async () => {
            setErr(null);
            const m = leerMonto(monto);
            if (!m) return setErr("Escribí el monto.");
            setGuardando(true);
            const e = await onGuardar(m, fecha, obs.trim() || null);
            setGuardando(false);
            if (e) setErr("No se pudo guardar: " + e);
          }}
          className="btn-sol py-2.5"
        >
          <Check size={18} strokeWidth={3} /> {guardando ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
