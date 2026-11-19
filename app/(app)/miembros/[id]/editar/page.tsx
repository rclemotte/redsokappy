import MemberForm from "@/components/MemberForm";
import EditarExtras from "@/components/EditarExtras";

export const dynamic = "force-dynamic";

export default function EditarPersonaPage({ params }: { params: { id: string } }) {
  return (
    <>
      <MemberForm id={Number(params.id)} />
      <EditarExtras id={Number(params.id)} />
    </>
  );
}
