import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { miPerfil } from "@/lib/perfil";
import ContribucionesClient from "@/components/ContribucionesClient";

export const dynamic = "force-dynamic";

// Kofu: solo ADMINISTRADOR y quienes tienen el permiso de contribuciones (los montos son reservados).
export default async function ContribucionesPage() {
  const yo = await miPerfil(createClient());
  if (!yo?.contribuciones) redirect("/inicio");
  return <ContribucionesClient />;
}
