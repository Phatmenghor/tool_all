/** Selectors that read account state. */
import { RootState } from "@/redux/store";

export const selectAccount = (state: RootState) => state.account;
export const selectPlanLimits = (state: RootState) => state.account.limits;
export const selectFavorites = (state: RootState) => state.account.favorites;
