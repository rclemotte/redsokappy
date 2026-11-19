"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/ui";

export type PersonaBuscada = { id_persona: number; nombre: string; han: string | null; cabildo: string | null };

// Buscador de personas de toda la SGPy (por nombre, desde 3 letras).
export default function BuscarPersona({
  valor,
  onElegir,
  placeholder = "Buscar persona por nombre…",
}: {
  valor: PersonaBuscada | null;
  onElegir: (p: PersonaBuscada | null) => void;
  placeholder?: string;
}) {
  const supabase = createClient();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<PersonaBuscada[]>([]);
  const [buscando, setBuscando] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (t.current) clearTimeout(t.current);
    if (q.trim().length < 3) {
      setRes([]);
      return;
    }
    setBuscando(true);
    t.current = setTimeout(async () => {
      const { data } = await supabase.rpc("buscar_personas", { p_texto: q });
      setRes(((data as any[]) ?? []).map((x) => ({ id_persona: x.id_persona, nombre: x.nombre, han: x.han, cabildo: x.cabildo })));
      setBuscando(false);
    }, 300);
  }, [q]); // eslint-disable-line

  if (valor) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border-2 border-marca bg-marca-50/50 p-3">
        <Avatar nombre={valor.nombre} size={40} />
        <div className="min-w-0 flex-1">
          <div className="truncate font-bold">{valor.nombre}</div>
          <div className="truncate text-xs font-semibold text-tinta-suave">
            {[valor.han && `Han ${valor.han}`, valor.cabildo].filter(Boolean).join(" · ") || "Sin han asignado"}
          </div>
        </div>
        <button type="button" onClick={() => onElegir(null)} aria-label="Cambiar persona" className="rounded-full p-1.5 text-tinta-suave hover:bg-white">
          <X size={18} />
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-tinta-tenue" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="campo pl-11" autoComplete="off" />
      </div>
      {q.trim().length >= 3 && (
        <div className="mt-2 max-h-72 divide-y divide-linea overflow-y-auto rounded-2xl border-2 border-linea bg-white">
          {res.map((p) => (
            <button
              key={p.id_persona}
              type="button"
              onClick={() => { onElegir(p); setQ(""); }}
              className="flex w-full items-center gap-3 p-3 text-left transition hover:bg-marca-50/60"
            >
              <Avatar nombre={p.nombre} size={34} />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold">{p.nombre}</div>
                <div className="truncate text-xs font-semibold text-tinta-suave">
                  {[p.han && `Han ${p.han}`, p.cabildo].filter(Boolean).join(" · ") || "Sin han asignado"}
                </div>
              </div>
            </button>
          ))}
          {!buscando && res.length === 0 && <p className="p-3 text-sm font-semibold text-tinta-suave">No encontramos a nadie con ese nombre.</p>}
          {buscando && res.length === 0 && <p className="p-3 text-sm font-semibold text-tinta-tenue">Buscando…</p>}
        </div>
      )}
    </div>
  );
}
