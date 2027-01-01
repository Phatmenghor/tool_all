"use client";

/* Admin preview of the public Free API playground: the same endpoint list and request runner users get. */
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { AppButton } from "@/components/custom";
import { DetailModal } from "@/components/shared/modal/detail-modal";
import { useOptionalI18n } from "@/context/i18n-provider";
import contract from "../free-api-contract.json";
import EndpointSidebar from "./endpoint-sidebar";
import PlaygroundPanel from "./playground-panel";

/** `initial` is the operation shown first; `onClose` leaves the preview. */
export default function PreviewModal({ initial, onClose }: { initial: string; onClose: () => void }) {
  const { t } = useOptionalI18n();
  const [selected, setSelected] = useState(initial);
  const [search, setSearch] = useState("");
  const [apiKey, setApiKey] = useState("");
  const op = contract.find((x) => x.id === selected) ?? contract.find((x) => x.id === initial)!;

  return (
    <DetailModal
      isOpen
      onClose={onClose}
      size="full"
      title={t("freeApi.admin.preview")}
      description={t("freeApi.admin.previewHint")}
      primary={
        <AppButton
          type="button"
          leftIcon={<ExternalLink />}
          onClick={() => window.open(`/free-api/playground?op=${op.id}`, "_blank", "noopener,noreferrer")}
        >
          {t("freeApi.admin.openPublic")}
        </AppButton>
      }
    >
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <EndpointSidebar selected={op} search={search} onSearch={setSearch} onSelect={setSelected} />
        <div className="min-w-0">
          <PlaygroundPanel key={op.id} op={op} docs={false} apiKey={apiKey} onApiKey={setApiKey} />
        </div>
      </div>
    </DetailModal>
  );
}
