import type { NextRequest } from "next/server";
import { getMediaMiddlewareUrl } from "@/config/env";
import { proxy } from "@/lib/upstream-proxy";

function route(request: NextRequest) {
  return proxy(request, getMediaMiddlewareUrl());
}
export { route as GET, route as HEAD };
