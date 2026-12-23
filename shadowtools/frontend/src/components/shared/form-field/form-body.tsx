"use client";

/** Form body component (form field area). */
import React from "react";
import { AppScrollArea } from "@/components/custom/app-scroll-area";
import { cn } from "@/lib/utils";

interface FormBodyProps {
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}

export function FormBody({ children, className, contentClassName }: FormBodyProps) {
  return (
    <AppScrollArea className={cn("flex-1 overflow-y-auto", className)}>
      <div className={cn("space-y-6 px-6 py-4", contentClassName)}>{children}</div>
    </AppScrollArea>
  );
}
