import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { miPerfil } from "@/lib/perfil";
import KofuMesClient from "@/components/KofuMesClient";

export const dynamic = "force-dynamic";

// Kofu por mes (sí / no). Para quien carga datos; con montos activados se usa Contribuciones.
export default async function KofuPage() {
  const yo = await miPerfil(createClient());
  if (!yo?.esEditor || yo.kofuMontos) redirect("/inicio");
  return <KofuMesClient />;
}
