/** Page for the profile route. */
import { redirect } from "next/navigation";
import { ROUTES } from "@/constants/app-routes/routes";

export default function PublicProfileRedirectPage() {
  redirect(ROUTES.ACCOUNT.INDEX);
}
