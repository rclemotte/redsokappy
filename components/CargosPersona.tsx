"use client";

import { useEffect, useState } from "react";
import { Award, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import Combobox from "@/components/Combobox";
import { fechaCorta, type PersonaTookan } from "@/lib/tookan";

export type CargoPersona = { id_persona_cargo: number; cargo_texto: string; fecha_asuncion: string | null };

const NIVELES = [
  { v: "HAN", l: "Han" },
  { v: "DISTRITO", l: "Distrito" },
  { v: "CABILDO", l: "Cabildo" },
  { v: "REGION", l: "Región" },
  { v: "NACIONAL", l: "Nacional" },
];

// Cargos vigentes. En la ficha solo se muestran; se agregan y terminan desde "Editar".
export default function CargosPersona({
  persona,
  cargos,
  editable,
  onCambio,
}: {
  persona: PersonaTookan;
  cargos: CargoPersona[];
  editable: boolean;
  onCambio: () => void;
}) {
  const supabase = createClient();
  const [agregando, setAgregando] = useState(false);

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between">
        <h2 className="subtitulo flex items-center gap-2"><Award size={20} className="text-marca" /> Cargos</h2>
        {editable && persona.han && !agregando && (
          <button onClick={() => setAgregando(true)} className="btn-chico bg-marca-50 text-marca"><Plus size={16} strokeWidth={3} /> Agregar</button>
        )}
      </div>
      <div className="mt-3 space-y-2">
        {cargos.map((c) => (
          <div key={c.id_persona_cargo} className="flex items-center justify-between gap-3 rounded-2xl bg-crema px-4 py-3">
            <div>
              <div className="font-bold">{c.cargo_texto}</div>
              {c.fecha_asuncion && <div className="text-xs font-semibold text-tinta-suave">Desde {fechaCorta(c.fecha_asuncion)}</div>}
            </div>
            {editable && (
              <button
                aria-label="Terminar cargo"
                onClick={async () => {
                  if (!confirm(`¿Terminar el cargo "${c.cargo_texto}"? Queda en el historial.`)) return;
                  await supabase.from("persona_cargo").update({ fecha_fin: new Date().toISOString().slice(0, 10) }).eq("id_persona_cargo", c.id_persona_cargo);
                  onCambio();
                }}
                className="rounded-full p-1.5 text-tinta-tenue hover:bg-white"
              >
                <X size={18} />
              </button>
            )}
          </div>
        ))}
        {cargos.length === 0 && !agregando && <p className="text-sm font-semibold text-tinta-suave">Sin cargo.</p>}
        {editable && !persona.han && <p className="text-xs font-semibold text-tinta-tenue">Para agregar un cargo, la persona tiene que tener han.</p>}
        {agregando && <NuevoCargo persona={persona} onListo={() => { setAgregando(false); onCambio(); }} />}
      </div>
    </section>
  );
}

function NuevoCargo({ persona, onListo }: { persona: PersonaTookan; onListo: () => void }) {
  const supabase = createClient();
  const [funciones, setFunciones] = useState<{ value: string; label: string }[]>([]);
  const [funcion, setFuncion] = useState("");
  const [nivel, setNivel] = useState("HAN");
  const [division, setDivision] = useState(persona.division ?? "");
  const [desde, setDesde] = useState("");
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("cargo").select("id_cargo, cargo").eq("activo", true).order("orden").then(({ data }) =>
      setFunciones((data ?? []).map((c: any) => ({ value: String(c.id_cargo), label: c.cargo })))
    );
  }, []); // eslint-disable-line

  async function guardar() {
    setErr(null);
    if (!funcion) return setErr("Elegí la función.");
    const { data: est } = await supabase.from("vw_estructura").select("id_han, id_distrito, id_cabildo, id_region").eq("id_han", persona.id_han).single();
    if (!est) return setErr("La persona no tiene han asignado.");
    const fila: any = {
      id_persona: persona.id_persona,
      id_cargo: Number(funcion),
      nivel,
      division: division || null,
      fecha_asuncion: desde || null,
      id_han: nivel === "HAN" ? est.id_han : null,
      id_distrito: nivel === "DISTRITO" ? est.id_distrito : null,
      id_cabildo: nivel === "CABILDO" ? est.id_cabildo : null,
      id_region: nivel === "REGION" ? est.id_region : null,
    };
    const { error } = await supabase.from("persona_cargo").insert(fila);
    if (error) return setErr(error.message);
    onListo();
  }

  return (
    <div className="space-y-3 rounded-2xl border-2 border-marca-100 p-4">
      <Combobox value={funcion} onChange={setFuncion} options={funciones} placeholder="Función…" />
      <div className="sin-scroll flex gap-2 overflow-x-auto">
        {NIVELES.map((n) => (
          <button key={n.v} type="button" onClick={() => setNivel(n.v)} className={`chip ${nivel === n.v ? "chip-on" : ""}`}>{n.l}</button>
        ))}
      </div>
      <div className="sin-scroll flex gap-2 overflow-x-auto">
        {[{ v: "", l: "General" }, ...["DS", "DF", "DJM", "DJF", "GE"].map((d) => ({ v: d, l: d }))].map((d) => (
          <button key={d.v} type="button" onClick={() => setDivision(d.v)} className={`chip ${division === d.v ? "chip-on" : ""}`}>{d.l}</button>
        ))}
      </div>
      <label className="block">
        <span className="etiqueta">Asumió el cargo</span>
        <input type="date" className="campo" value={desde} onChange={(e) => setDesde(e.target.value)} />
      </label>
      {err && <p className="text-sm font-bold text-red-600">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onListo} className="btn-borde py-2.5">Cancelar</button>
        <button type="button" onClick={guardar} className="btn-sol py-2.5">Guardar</button>
      </div>
    </div>
  );
}
