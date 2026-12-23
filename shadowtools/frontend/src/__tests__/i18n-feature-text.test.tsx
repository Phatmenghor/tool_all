/* Translated filter labels, validation messages, friendly errors and shared modal text (real en.json / kh.json values). */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import en from "@/i18n/messages/en.json";
import kh from "@/i18n/messages/kh.json";
import { translator } from "@/i18n";
import { getFeedbackRatingFilter, getStatusFilter, getToolStatusFilter } from "@/constants/filters";
import { getErrorMessage, setErrorLocale } from "@/lib/errors";
import { loginSchema } from "@/features/auth/store/models/schema/auth-schema";
import { TextField } from "@/components/shared/form-field/text-field";
import { I18nPreviewScope } from "@/context/i18n-provider";
import { ConfirmModal, DeleteConfirmationModal, EntityFormModal } from "@/components/shared/modal";

const tEn = translator("en");
const tKh = translator("kh");

describe("filter options", () => {
  it("are built from the translator, so each language gets its own labels", () => {
    expect(getStatusFilter(tEn).map((o) => o.label)).toEqual([en.filters.allStatus, en.filters.status.ACTIVE, en.filters.status.INACTIVE]);
    expect(getStatusFilter(tKh).map((o) => o.label)).toEqual([kh.filters.allStatus, kh.filters.status.ACTIVE, kh.filters.status.INACTIVE]);
    expect(getToolStatusFilter(tKh).every((o) => o.label !== o.value && !o.label.startsWith("filters."))).toBe(true);
  });

  it("keeps stored values stable and pluralises the rating labels", () => {
    const rating = getFeedbackRatingFilter(tEn);
    expect(rating.map((o) => o.value)).toEqual(["ALL", "5", "4", "3", "2", "1"]);
    expect(rating[1].label).toBe("5 stars");
    expect(rating[5].label).toBe("1 star");
  });
});

describe("friendly errors", () => {
  it("follow the active language and fall back to English", () => {
    const err = { response: { status: 404 } };
    expect(getErrorMessage(err)).toBe(en.errors.friendly[404]);
    setErrorLocale("kh");
    expect(getErrorMessage(err)).toBe(kh.errors.friendly[404]);
    setErrorLocale("en");
    expect(getErrorMessage({ code: "ERR_NETWORK" })).toBe(en.errors.friendly.network);
  });
});

describe("validation messages", () => {
  function Harness() {
    const { control, handleSubmit, formState } = useForm({
      resolver: zodResolver(loginSchema),
      defaultValues: { email: "", password: "" },
    });
    return (
      <form onSubmit={handleSubmit(() => undefined)}>
        <TextField control={control} name="email" label="Email" error={formState.errors.email} />
        <button type="submit">go</button>
      </form>
    );
  }

  it("show the English text from en.json by default", async () => {
    render(<Harness />);
    fireEvent.click(screen.getByText("go"));
    expect(await screen.findByText(en.validation.emailRequired)).toBeInTheDocument();
  });

  it("show the Khmer text inside a Khmer scope", async () => {
    render(
      <I18nPreviewScope locale="kh">
        <Harness />
      </I18nPreviewScope>,
    );
    fireEvent.click(screen.getByText("go"));
    expect(await screen.findByText(kh.validation.emailRequired)).toBeInTheDocument();
  });
});

describe("shared modals", () => {
  it("EntityFormModal builds its text from keys and the entity name", () => {
    render(
      <EntityFormModal isOpen onClose={() => {}} isCreate entityName="category" isSubmitting={false} isDirty={false} onSubmit={() => {}}>
        x
      </EntityFormModal>,
    );
    expect(screen.getByText(tEn("modal.createTitle", { entity: "category" }))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: tEn("modal.createSubmit", { entity: "category" }) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: en.common.cancel })).toBeInTheDocument();
  });

  it("ConfirmModal shows Khmer default labels in a Khmer scope", () => {
    render(
      <I18nPreviewScope locale="kh">
        <ConfirmModal isOpen onClose={() => {}} onConfirm={() => {}} title="T" />
      </I18nPreviewScope>,
    );
    expect(screen.getByRole("button", { name: kh.common.confirm })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: kh.common.cancel })).toBeInTheDocument();
  });

  it("DeleteConfirmationModal shows the Khmer critical wording", () => {
    render(
      <I18nPreviewScope locale="kh">
        <DeleteConfirmationModal isOpen onClose={() => {}} onDelete={async () => {}} title="D" description="d" variant="critical" />
      </I18nPreviewScope>,
    );
    expect(screen.getByRole("button", { name: kh.common.deletePermanently })).toBeInTheDocument();
    expect(screen.getByText(`d ${kh.common.cannotUndo}`)).toBeInTheDocument();
  });
});
