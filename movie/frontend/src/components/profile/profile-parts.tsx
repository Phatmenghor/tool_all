/* Building blocks shared by AdminProfile and PublicProfile (Facebook-style account menu). */
"use client";

import { useOptionalI18n } from "@/context/i18n-provider";
import { LogOut } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ConfirmModal } from "@/components/shared/modal/confirm-modal";
import { getInitials } from "@/lib/access";
import { resolveImageUrl, type ImageSize } from "@/lib/files";
import { cn } from "@/lib/utils";

export function ProfileAvatar({
  name,
  src,
  className,
  size = "sm",
}: {
  name?: string | null;
  src?: string | null;
  className?: string;
  size?: ImageSize;
}) {
  return (
    <Avatar className={cn("h-9 w-9 ring-2 ring-primary/20", className)}>
      {src ? (
        <AvatarImage src={resolveImageUrl(src, size)} alt={name ?? ""} />
      ) : null}
      <AvatarFallback className="bg-primary/10 text-sm font-bold text-primary">
        {getInitials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export function LogoutConfirm({
  open,
  onOpenChange,
  onConfirm,
  description,
  confirmLabel = "Sign out",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onConfirm: () => void;
  description: string;
  confirmLabel?: string;
}) {
  const { t } = useOptionalI18n();
  return (
    <ConfirmModal
      isOpen={open}
      onClose={() => onOpenChange(false)}
      onConfirm={() => {
        onConfirm();
        onOpenChange(false);
      }}
      title={t("authentication.logOut")}
      description={description}
      variant="warning"
      destructive
      confirmLabel={confirmLabel}
      cancelLabel={t("common.cancel")}
      confirmIcon={<LogOut />}
    />
  );
}
