"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ModalMode } from "@/constants/app-resource/status/status";
import { STATUS_OPTIONS, USER_ROLE_OPTIONS } from "@/constants/app-resource/status/filter-status";
import { EntityFormModal } from "@/components/shared/modal/entity-form-modal";
import { TextField } from "@/components/shared/form-field/text-field";
import { PasswordField } from "@/components/shared/form-field/password-field";
import { SelectField } from "@/components/shared/form-field/select-field";
import { showToast } from "@/components/shared/common/show-toast";
import { getFieldError } from "@/utils/common/get-field-error";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { UserFormData, createUserSchema, updateUserSchema } from "../store/models/schema/users-schema";
import { createUserService, fetchUserByIdService, updateUserService } from "../store/thunks/users-thunks";
import { clearError, clearSelected } from "../store/slice/users-slice";
import { selectError, selectIsFetchingDetail, selectOperations } from "../store/selectors/users-selector";

type Props = { mode: ModalMode; userId?: string; onClose: () => void; isOpen: boolean };

const EMPTY: UserFormData = { email: "", displayName: "", password: "", role: "USER", plan: "FREE" };
const PLAN_OPTIONS = [{ value: "FREE", label: "Free" }, { value: "PRO", label: "Pro" }, { value: "BUSINESS", label: "Business" }];

export default function UserModal({ isOpen, onClose, userId, mode }: Props) {
  const isCreate = mode === ModalMode.CREATE_MODE;
  const dispatch = useAppDispatch();
  const { isCreating, isUpdating } = useAppSelector(selectOperations);
  const isFetchingDetail = useAppSelector(selectIsFetchingDetail);
  const reduxError = useAppSelector(selectError);

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<UserFormData>({
    resolver: zodResolver(isCreate ? createUserSchema : updateUserSchema) as never,
    defaultValues: EMPTY,
    mode: "onChange",
  });

  useEffect(() => {
    if (!isOpen) return;
    dispatch(clearError());
    if (isCreate) {
      reset(EMPTY);
      return;
    }
    if (!userId) return;
    dispatch(fetchUserByIdService(userId))
      .unwrap()
      .then((u) => reset({ id: u.id, email: u.email, displayName: u.displayName, role: u.role, plan: u.plan, status: u.status }))
      .catch(() => undefined);
  }, [isOpen, isCreate, userId, reset, dispatch]);

  const handleClose = () => {
    reset(EMPTY);
    dispatch(clearError());
    dispatch(clearSelected());
    onClose();
  };

  const onSubmit = async (data: UserFormData) => {
    try {
      if (isCreate) {
        const result = await dispatch(
          createUserService({ email: data.email, displayName: data.displayName, password: data.password ?? "", role: data.role, plan: data.plan })
        ).unwrap();
        showToast.success(`User "${result.displayName}" created successfully`);
      } else {
        const result = await dispatch(
          updateUserService({ userId: data.id!, userData: { displayName: data.displayName, role: data.role, plan: data.plan, status: data.status } })
        ).unwrap();
        showToast.success(`User "${result.displayName}" updated successfully`);
      }
      handleClose();
    } catch (error) {
      showToast.error((error as string) || "Failed to save user");
    }
  };

  const busy = isCreate ? isCreating : isUpdating;

  return (
    <EntityFormModal
      isOpen={isOpen}
      onClose={handleClose}
      isCreate={isCreate}
      entityName="user"
      isSubmitting={busy}
      isDirty={isDirty}
      isFetchingDetail={isFetchingDetail}
      error={reduxError}
      onSubmit={handleSubmit(onSubmit)}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <TextField control={control} name="displayName" label="Name" disabled={busy} required error={getFieldError(errors.displayName)} />
        <TextField control={control} name="email" label="Email" type="email" disabled={busy || !isCreate} required error={getFieldError(errors.email)} />
        {isCreate && (
          <PasswordField control={control} name="password" label="Password" disabled={busy} required error={getFieldError(errors.password)} />
        )}
        <SelectField control={control} name="role" label="Role" options={USER_ROLE_OPTIONS} disabled={busy} required error={getFieldError(errors.role)} />
        <SelectField control={control} name="plan" label="Plan" options={PLAN_OPTIONS} disabled={busy} error={getFieldError(errors.plan)} />
        {!isCreate && (
          <SelectField control={control} name="status" label="Status" options={STATUS_OPTIONS} disabled={busy} error={getFieldError(errors.status)} />
        )}
      </div>
    </EntityFormModal>
  );
}
