import { PagedData } from "@/redux/store/crud-factory";
import { UserResponseModel } from "@/redux/features/auth/store/models/response/auth-response";

export type AdminUserResponseModel = UserResponseModel;
export type AllUsersResponseModel = PagedData<AdminUserResponseModel>;
