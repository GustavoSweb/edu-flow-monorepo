"use client";

import { useState } from "react";
import { Button, IconLink } from "@/shared/ui";

/** Copia o link público de verificação do certificado. */
export function CopyLinkButton({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      onClick={async () => {
        await navigator.clipboard?.writeText(`${window.location.origin}${path}`).catch(() => undefined);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
    >
      <IconLink size={18} /> <span aria-live="polite">{copied ? "Link copiado" : "Copiar link"}</span>
    </Button>
  );
}
