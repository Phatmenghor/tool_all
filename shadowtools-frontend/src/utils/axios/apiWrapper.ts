// utils/apiWrapper.ts
import { createAsyncThunk } from "@reduxjs/toolkit";
import { AxiosError } from "axios";
import { ApiErrorPayload } from "@/models/common";

export const createApiThunk = <ReturnType, ArgType = void, RawType = ReturnType>(
  typePrefix: string,
  apiCall: (arg: ArgType) => Promise<RawType>,
  options?: {
    transformResponse?: (data: RawType) => ReturnType;
    logError?: boolean;
  }
) => {
  return createAsyncThunk<ReturnType, ArgType>(
    typePrefix,
    async (arg, { rejectWithValue }) => {
      try {
        const response = await apiCall(arg);
        return options?.transformResponse
          ? options.transformResponse(response)
          : (response as unknown as ReturnType);
      } catch (error: unknown) {
        if (options?.logError !== false) {
          console.error(`Error in ${typePrefix}:`, error);
        }

        const axiosError = error as AxiosError<ApiErrorPayload> | undefined;
        const serverMessage = axiosError?.response?.data?.message;
        if (serverMessage) {
          return rejectWithValue(serverMessage);
        }

        if (error instanceof Error && error.message) {
          return rejectWithValue(error.message);
        }

        return rejectWithValue("An unexpected error occurred");
      }
    }
  );
};
