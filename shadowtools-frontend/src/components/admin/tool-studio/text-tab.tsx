"use client";

/* Admin Tool Studio: General Settings, All EN + KH Texts/SEO/Limitations, and Full Visual Definition Editor. */
import { useEffect, useState } from "react";
import { showToast } from "@/components/shared/common/show-toast";
import { useOptionalI18n } from "@/context/i18n-provider";
import type { CategorySummary, ToolDefinitionJson, ToolTranslation } from "@/models/catalog/catalog.model";
import { DefinitionEditor } from "./definition-editor";
import { type GeneralDraft, GeneralSettingsCard } from "./general-settings-card";
import { errMsg, studioApi } from "./studio-common";
import { type BilingualTranslationsDraft, BilingualTextsCard } from "./translations-card";

interface Props {
  toolId: string;
  translations: Record<string, ToolTranslation>;
  definition: ToolDefinitionJson;
  onChanged: () => Promise<void> | void;
  general?: GeneralDraft;
  categories?: CategorySummary[];
  onSaveGeneral?: (next: GeneralDraft) => Promise<void>;
}

export function TextTab({ toolId, translations, definition, onChanged, general, categories = [], onSaveGeneral }: Props) {
  const { t } = useOptionalI18n();
  const [tr, setTr] = useState<BilingualTranslationsDraft>({ en: translations.en ?? {}, kh: translations.kh ?? {} });
  const [gen, setGen] = useState<GeneralDraft | null>(general ?? null);
  const [savingGen, setSavingGen] = useState(false);
  const [savingTr, setSavingTr] = useState(false);
  const [savingDef, setSavingDef] = useState(false);

  useEffect(() => { setTr({ en: translations.en ?? {}, kh: translations.kh ?? {} }); }, [translations]);
  useEffect(() => { setGen(general ?? null); }, [general]);

  const saveGeneral = async () => {
    if (!gen || !onSaveGeneral) return;
    if (!gen.categoryId || gen.name.trim().length < 2 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(gen.slug.trim())) {
      showToast.error(t("admin.toolStudio.general.validation"));
      return;
    }
    setSavingGen(true);
    try {
      await onSaveGeneral(gen);
      showToast.success(t("admin.toolStudio.saved"));
    } catch (e) {
      showToast.error(errMsg(e, t("admin.toolStudio.saveFailed")));
    } finally {
      setSavingGen(false);
    }
  };

  const saveTr = async () => {
    if (!tr.en.name?.trim()) { showToast.error(t("admin.toolStudio.text.nameRequired")); return; }
    setSavingTr(true);
    try { await studioApi.saveTranslations(toolId, tr); await onChanged(); showToast.success(t("admin.toolStudio.saved")); }
    catch (e) { showToast.error(errMsg(e, t("admin.toolStudio.saveFailed"))); }
    finally { setSavingTr(false); }
  };

  const saveDef = async (def: ToolDefinitionJson) => {
    setSavingDef(true);
    try { await studioApi.saveDefinition(toolId, def); await onChanged(); showToast.success(t("admin.toolStudio.saved")); }
    catch (e) { showToast.error(errMsg(e, t("admin.toolStudio.saveFailed"))); }
    finally { setSavingDef(false); }
  };

  return (
    <div className="space-y-5" data-testid="text-tab">
      {gen && onSaveGeneral && (
        <GeneralSettingsCard value={gen} onChange={setGen} categories={categories} onSave={() => void saveGeneral()} saving={savingGen} />
      )}
      <BilingualTextsCard value={tr} onChange={setTr} onSave={() => void saveTr()} saving={savingTr} />
      <DefinitionEditor definition={definition} onSave={saveDef} saving={savingDef} />
    </div>
  );
}
