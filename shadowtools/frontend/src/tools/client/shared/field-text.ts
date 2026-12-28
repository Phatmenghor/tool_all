import { lookupCategoryText } from "@/i18n/category-text";
import { runtimeT } from "@/i18n/runtime";

/** A field name an engine puts into an error message ("the loan amount"), in the language of the page. */
export const fieldText = (label: string) => lookupCategoryText(runtimeT, label) ?? label;
