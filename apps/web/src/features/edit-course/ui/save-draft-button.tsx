"use client";

import { useState } from "react";
import { Button } from "@/shared/ui";
import { saveDraft } from "../api/save-draft";

export function SaveDraftButton({ courseId }: { courseId: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  return (
    <Button
      variant="secondary"
      disabled={state === "saving"}
      onClick={async () => {
        setState("saving");
        await saveDraft(courseId, "draft", {});
        setState("saved");
      }}
    >
      <span aria-live="polite">{state === "saving" ? "Salvando…" : state === "saved" ? "Rascunho salvo" : "Salvar rascunho"}</span>
    </Button>
  );
}
