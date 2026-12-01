"use client";

import { useSyncExternalStore } from "react";

// O Supabase devolve links vencidos ou já usados no endereço depois do #. Esta tela mostra o aviso certo.
function assinar(aoMudar: () => void) {
  window.addEventListener("hashchange", aoMudar);
  return () => window.removeEventListener("hashchange", aoMudar);
}

export function AvisoLinkExpirado() {
  const endereco = useSyncExternalStore(assinar, () => window.location.hash, () => "");
  const parametros = new URLSearchParams(endereco.replace(/^#/, ""));
  const expirado = parametros.get("error_code") === "otp_expired" || parametros.get("error") === "access_denied";
  if (!expirado) return null;
  return (
    <p role="alert" className="rounded-[10px] bg-[#FBEDED] p-3.5 font-semibold text-[#8A1C1C]">
      Este link expirou ou já foi usado. Peça um novo na opção Redefinir senha.
    </p>
  );
}
