import type { NextRequest } from "next/server";
import { getBackendApiUrl } from "@/config/env";
import { proxy } from "@/lib/upstream-proxy";

function route(request: NextRequest) {
  return proxy(request, getBackendApiUrl());
}
export {
  route as GET,
  route as HEAD,
  route as POST,
  route as PUT,
  route as DELETE,
};
