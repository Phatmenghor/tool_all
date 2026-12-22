import { fetchAdminProviders, updateAdminProvider, testAdminProvider } from "./providers.service";
import { createApiThunk } from "@/utils/axios/apiWrapper";
import type { Provider, ProviderTestResult, UpdateProviderParams, ProvidersState } from "./providers.model";
import { createSlice, isAnyOf } from "@reduxjs/toolkit";
import type { RootState, AppDispatch } from "@/redux/store";
import { useDispatch, useSelector } from "react-redux";

export const fetchProvidersService = createApiThunk<Provider[]>(
  "providers/fetchAll",
  () => fetchAdminProviders(),
);

export const updateProviderService = createApiThunk<Provider, UpdateProviderParams>(
  "providers/update",
  async ({ providerId, providerData }) =>
    updateAdminProvider(providerId, providerData),
);

export const testProviderService = createApiThunk<ProviderTestResult, string>(
  "providers/test",
  testAdminProvider,
);

const initialState: ProvidersState = {
  items: [],
  isLoading: true,
  error: null,
  testingId: null,
  updatingId: null,
};

const providersSlice = createSlice({
  name: "providers",
  initialState,
  reducers: {
    clearError(state) {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchProvidersService.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchProvidersService.fulfilled, (state, action) => {
        state.items = action.payload;
      })
      .addCase(updateProviderService.pending, (state, action) => {
        state.updatingId = action.meta.arg.providerId;
        state.error = null;
      })
      .addCase(updateProviderService.fulfilled, (state, action) => {
        const index = state.items.findIndex((provider) => provider.id === action.payload.id);
        if (index !== -1) state.items[index] = action.payload;
      })
      .addCase(testProviderService.pending, (state, action) => {
        state.testingId = action.meta.arg;
        state.error = null;
      })
      .addMatcher(fetchProvidersService.settled, (state) => {
        state.isLoading = false;
      })
      .addMatcher(updateProviderService.settled, (state, action) => {
        if (state.updatingId === action.meta.arg.providerId) state.updatingId = null;
      })
      .addMatcher(testProviderService.settled, (state, action) => {
        if (state.testingId === action.meta.arg) state.testingId = null;
      })
      .addMatcher(isAnyOf(fetchProvidersService.rejected, updateProviderService.rejected, testProviderService.rejected), (state, action) => {
        state.error = typeof action.payload === "string" ? action.payload : action.error.message ?? null;
      });
  },
});

export const { clearError } = providersSlice.actions;

export const selectProvidersState = (state: RootState) => state.providers;

export function useProvidersState() {
  const dispatch = useDispatch<AppDispatch>();
  const state = useSelector(selectProvidersState);
  return { state, ...state, dispatch };
}

export default providersSlice.reducer;
