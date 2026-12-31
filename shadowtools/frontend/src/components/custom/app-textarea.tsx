"use client";

import * as React from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type AppTextareaProps = React.ComponentProps<typeof Textarea>;

/** Application-level multiline text input wrapping the shared UI Textarea. */
export const AppTextarea = React.forwardRef<HTMLTextAreaElement, AppTextareaProps>(({ className, ...props }, ref) => {
  return <Textarea ref={ref} className={cn("aria-[invalid=true]:border-destructive", className)} {...props} />;
});
AppTextarea.displayName = "AppTextarea";
