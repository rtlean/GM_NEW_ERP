import { telaLiberada } from "@/lib/acesso";
import { baixarArquivo } from "@/lib/minutas";
import { nomeDownload } from "@/lib/minutas-regras";
import { TIPOS } from "@/lib/contratos-documentos-regras";

// Entrega uma minuta (.docx) para quem está logado e tem a tela Minutas.
export const dynamic = "force-dynamic";

export async function GET(_pedido: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await telaLiberada("minutas"))) return new Response("Não autorizado.", { status: 401 });

  const { id } = await params;
  const arquivoId = Number(id);
  if (!Number.isInteger(arquivoId) || arquivoId <= 0) return new Response("Não encontrado.", { status: 404 });

  const minuta = await baixarArquivo(arquivoId);
  if (!minuta) return new Response("Minuta não encontrada.", { status: 404 });

  const nome = nomeDownload(minuta.locatario, new Date(minuta.enviadoEm));
  return new Response(new Blob([minuta.bytes as BlobPart], { type: TIPOS.docx.mime }), {
    headers: {
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
