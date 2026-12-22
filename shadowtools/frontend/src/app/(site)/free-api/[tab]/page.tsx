/** Page for the free api/[tab] route. */
import FreeApi from "@/components/free-api";
import { getT } from "@/i18n/server";
import {notFound} from "next/navigation";
export default async function Page({params}:{params:Promise<{tab:string}>}){
  const {tab}=await params;
  if(!["docs","playground","my-keys","dashboard"].includes(tab)) notFound();
  const {locale}=await getT();
  return <FreeApi tab={tab} kh={locale==="kh"}/>;
}
