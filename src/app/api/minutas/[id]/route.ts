import { telaLiberada } from "@/lib/acesso";
import { baixarMinuta } from "@/lib/minutas";
import { nomeDownload } from "@/lib/minutas-regras";
import { TIPOS } from "@/lib/contratos-documentos-regras";

// Entrega a minuta (.docx) do locatário só para quem está logado e tem a tela Minutas.
export const dynamic = "force-dynamic";

export async function GET(_pedido: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await telaLiberada("minutas"))) return new Response("Não autorizado.", { status: 401 });

  const { id } = await params;
  const locatarioId = Number(id);
  if (!Number.isInteger(locatarioId) || locatarioId <= 0) return new Response("Não encontrado.", { status: 404 });

  const minuta = await baixarMinuta(locatarioId);
  if (!minuta) return new Response("Este locatário ainda não tem minuta.", { status: 404 });

  const nome = nomeDownload(minuta.locatario, new Date());
  return new Response(new Blob([minuta.bytes as BlobPart], { type: TIPOS.docx.mime }), {
    headers: {
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
