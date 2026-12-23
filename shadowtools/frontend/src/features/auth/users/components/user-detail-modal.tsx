/* Full read-only profile of a user, shown from the eye action on the Users page. */
"use client";

import { AppImage } from "@/components/custom/app-image";
import { AuditSection, DetailItem, DetailModal, DetailSection } from "@/components/shared/modal/detail-modal";
import { Pill, useSignInRows } from "@/components/profile/sign-in-badges";
import { ProfileAvatar } from "@/components/profile/profile-parts";
import { dateTimeFormat } from "@/utils/date/date-time-format";
import { getRoleColor, getStatusColor } from "@/utils/styles/enum-style";
import type { AdminUserResponseModel } from "../store/models/response/users-response";

function coverFallback(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360;
  return { background: `linear-gradient(120deg, hsl(${h} 80% 55%), hsl(${(h + 60) % 360} 80% 50%) 55%, hsl(${(h + 130) % 360} 75% 45%))` };
}

const fmtDate = (v?: string | null) =>
  v ? new Date(v + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : null;

function SignInSection({ user }: { user: AdminUserResponseModel }) {
  const r = useSignInRows(user);
  const p = user.authProvider ?? "LOCAL";
  const providerTone = p === "GOOGLE" ? "google" : p === "BOTH" ? "both" : "email";
  return (
    <DetailSection title={r.t("signIn.blockTitle")} columns={2}>
      <DetailItem
        label={r.t("signIn.method")}
        value={
          <Pill tone={providerTone} testId="signin-method">
            {r.method}
          </Pill>
        }
      />
      <DetailItem
        label={r.t("signIn.googleLinked")}
        value={
          <Pill tone={r.linked ? "ok" : "muted"} testId="google-linked">
            {r.linked ? r.t("signIn.connected") : r.t("signIn.notLinked")}
          </Pill>
        }
      />
      <DetailItem
        label={r.t("signIn.emailVerified")}
        value={
          <Pill tone={r.verified ? "ok" : "warn"} testId="email-verified">
            {r.verified ? r.t("signIn.verified") : r.t("signIn.unverified")}
          </Pill>
        }
      />
      <DetailItem
        label={r.t("signIn.password")}
        value={
          <Pill tone={r.hasPassword ? "ok" : "muted"} testId="password-state">
            {r.hasPassword ? r.t("signIn.passwordSetShort") : r.t("signIn.passwordNotSet")}
          </Pill>
        }
      />
    </DetailSection>
  );
}

export function UserDetailModal({
  user,
  onClose,
  onEdit,
}: {
  user: AdminUserResponseModel | null;
  onClose: () => void;
  onEdit: (user: AdminUserResponseModel) => void;
}) {
  if (!user) return null;
  return (
    <DetailModal
      isOpen
      onClose={onClose}
      title="User details"
      badge={<span className={`text-xs font-semibold uppercase tracking-wide ${getStatusColor(user.status)}`}>{user.status}</span>}
      size="2xl"
      flush
      onEdit={() => onEdit(user)}
      editLabel="Edit user"
    >
      {/* hero: cover + avatar + headline */}
      <div className="relative h-32 w-full bg-muted sm:h-40" style={user.coverUrl ? undefined : coverFallback(user.fullName)}>
        {user.coverUrl && <AppImage src={user.coverUrl} alt="Cover photo" responsive sizes="900px" className="h-full w-full" />}
      </div>
      <div className="flex flex-col gap-4 px-6 sm:flex-row sm:items-end">
        <ProfileAvatar
          name={user.fullName}
          src={user.avatarUrl}
          size="md"
          className="-mt-12 h-24 w-24 ring-4 ring-background sm:h-28 sm:w-28 [&_span]:text-3xl"
        />
        <div className="min-w-0 pb-1">
          <p className="truncate text-2xl font-bold">{user.fullName}</p>
          <p className={`truncate text-sm ${getRoleColor(user.adminAccess)}`}>{user.roleName ?? user.role}</p>
        </div>
      </div>

      {/* details: unified 2-per-row responsive sections */}
      <div className="space-y-4 p-6">
        <DetailSection title="Account" columns={2}>
          <DetailItem label="Email" value={user.email} />
          <DetailItem label="Name" value={user.fullName} />
          <DetailItem label="Role" value={<span className={getRoleColor(user.adminAccess)}>{user.roleName ?? user.role}</span>} />
          <DetailItem label="Status" value={<span className={getStatusColor(user.status)}>{user.status}</span>} />
        </DetailSection>

        <SignInSection user={user} />

        <DetailSection title="Profile" columns={2}>
          <DetailItem label="Job title" value={user.jobTitle} />
          <DetailItem label="Location" value={user.location} />
          <DetailItem label="Phone" value={user.phoneNumber} />
          <DetailItem label="Birthday" value={fmtDate(user.birthDate)} />
          <DetailItem
            label="Website"
            value={
              user.website ? (
                <a href={user.website} target="_blank" rel="noopener noreferrer" className="break-all text-primary hover:underline">
                  {user.website}
                </a>
              ) : null
            }
          />
          <DetailItem
            label="Description"
            wide
            value={
              user.description ? (
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{user.description}</p>
              ) : null
            }
          />
        </DetailSection>

        <AuditSection
          items={[
            { label: "Created at", value: user.createdAt ? dateTimeFormat(user.createdAt) : null },
            { label: "Created by", value: user.createdBy },
            { label: "Updated at", value: user.updatedAt ? dateTimeFormat(user.updatedAt) : null },
            { label: "Updated by", value: user.updatedBy },
            { label: "Last sign-in", value: user.lastLoginAt ? dateTimeFormat(user.lastLoginAt) : null },
          ]}
        />
      </div>
    </DetailModal>
  );
}
