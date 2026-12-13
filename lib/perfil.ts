// Datos del usuario logueado: nombre, rol y ámbito (qué parte de la SGPy ve).
export type MiPerfil = {
  nombre: string;
  idPersona: number | null;
  idRol: number;
  esAdmin: boolean;
  esEditor: boolean; // carga y corrige datos (Responsable, Encargado, Administrador)
  ambito: string | null; // "Cabildo Renacer", "Han Esperanza", "Toda la SGPy"…
  debeCambiarPassword: boolean;
  contribuciones: boolean; // ve y carga los aportes de kofu (montos)
  kofuMontos: boolean; // la SGPy registra montos de kofu (parámetro KOFU_MONTOS)
};

// ¿Se registran montos de kofu? Por defecto no: solo si la persona aporta o no.
export async function kofuMontos(supabase: any): Promise<boolean> {
  const { data } = await supabase.from("parametros").select("valor_num").eq("clave", "KOFU_MONTOS").maybeSingle();
  return Number(data?.valor_num ?? 0) === 1;
}

export async function miPerfil(supabase: any): Promise<MiPerfil | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: p } = await supabase
    .from("perfiles")
    .select("id_rol, id_persona, debe_cambiar_password, personas(nombre), region(nombre), cabildo(nombre), distrito(nombre), han(nombre)")
    .eq("id", user.id)
    .single();
  const idRol = Number(p?.id_rol ?? 2);
  // Aparte: si todavía no se corrió tookan_05, la columna no existe y no tiene que romper nada
  const { data: c } = await supabase.from("perfiles").select("contribuciones").eq("id", user.id).single();
  const montos = await kofuMontos(supabase);
  const ambito = p?.han?.nombre
    ? `Han ${p.han.nombre}`
    : p?.distrito?.nombre
    ? `Distrito ${p.distrito.nombre}`
    : p?.cabildo?.nombre
    ? `Cabildo ${p.cabildo.nombre}`
    : p?.region?.nombre
    ? `Región ${p.region.nombre}`
    : idRol === 3
    ? "Toda la SGPy"
    : null;
  return {
    nombre: p?.personas?.nombre ?? user.email?.split("@")[0] ?? "",
    idPersona: p?.id_persona ?? null,
    idRol,
    esAdmin: idRol === 3,
    esEditor: [1, 3, 4].includes(idRol),
    ambito,
    debeCambiarPassword: !!p?.debe_cambiar_password,
    contribuciones: montos && (idRol === 3 || !!c?.contribuciones),
    kofuMontos: montos,
  };
}
