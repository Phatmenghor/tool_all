import { RootState } from "@/redux/store";

export const selectAccount = (state: RootState) => state.account;
export const selectUsage = (state: RootState) => state.account.usage;
export const selectFavorites = (state: RootState) => state.account.favorites;
