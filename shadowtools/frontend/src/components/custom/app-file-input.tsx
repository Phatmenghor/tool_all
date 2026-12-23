/** Visually hidden file picker, opened from a button or dropzone through its ref. */
import * as React from "react";

export interface AppFileInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onChange"> {
  /** Called with the chosen files; the input is reset so the same file can be picked again. */
  onFiles: (files: File[]) => void;
}

/* Hidden <input type="file"> that reports a File[] and resets itself. */
export const AppFileInput = React.forwardRef<HTMLInputElement, AppFileInputProps>(({ onFiles, className = "sr-only", ...props }, ref) => (
  <input
    ref={ref}
    type="file"
    className={className}
    onChange={(e) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = "";
      onFiles(files);
    }}
    {...props}
  />
));
AppFileInput.displayName = "AppFileInput";
