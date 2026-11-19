"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import CargosPersona, { type CargoPersona } from "@/components/CargosPersona";
import FichaAportes from "@/components/FichaAportes";
import type { PersonaTookan } from "@/lib/tookan";

// En "Editar ficha": cargos, Paraguay Seikyo y kofu. Cada cambio se guarda al momento.
export default function EditarExtras({ id }: { id: number }) {
  const supabase = createClient();
  const [p, setP] = useState<PersonaTookan | null>(null);
  const [cargos, setCargos] = useState<CargoPersona[]>([]);

  async function cargarCargos() {
    const { data } = await supabase.from("vw_cargos_vigentes").select("id_persona_cargo, cargo_texto, fecha_asuncion").eq("id_persona", id).order("orden");
    setCargos((data as CargoPersona[]) ?? []);
  }

  useEffect(() => {
    supabase.from("vw_personas_tookan").select("*").eq("id_persona", id).single().then(({ data }) => setP((data as PersonaTookan) ?? null));
    cargarCargos();
  }, [id]); // eslint-disable-line

  if (!p) return null;

  return (
    <div className="mt-8">
      <div className="mb-3 px-1">
        <h2 className="titulo text-xl">Cargos, revista y kofu</h2>
        <p className="text-sm font-semibold text-tinta-suave">Estos cambios se guardan al momento, sin tocar &ldquo;Guardar cambios&rdquo;.</p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <div className="space-y-4">
          <CargosPersona persona={p} cargos={cargos} editable onCambio={cargarCargos} />
        </div>
        <div className="space-y-4">
          {p.activo && <FichaAportes persona={{ id_persona: p.id_persona, nombre: p.nombre_completo, han: p.han, cabildo: p.cabildo }} editable />}
        </div>
      </div>
    </div>
  );
}
