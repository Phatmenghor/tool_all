/** Action button component (button area). */
import { ReactNode } from "react";
import { AppButton, AppButtonProps } from "@/components/custom/app-button";
import { AppTooltipRoot, AppTooltipContent, AppTooltipProvider, AppTooltipTrigger } from "@/components/custom/app-tooltip";

interface ActionButtonProps extends Omit<AppButtonProps, "children" | "onClick"> {
  icon: ReactNode;
  tooltip: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}

export const ActionButton = ({
  icon,
  tooltip,
  onClick,
  variant = "outline",
  size = "sm",
  disabled = false,
  className = "",
  ...rest
}: ActionButtonProps) => (
  <AppTooltipProvider>
    <AppTooltipRoot>
      <AppTooltipTrigger asChild>
        <AppButton
          variant={variant}
          size={size}
          disabled={disabled}
          className={className}
          aria-label={tooltip}
          onClick={(e) => {
            e.stopPropagation();
            onClick();
          }}
          {...rest}
        >
          {icon}
        </AppButton>
      </AppTooltipTrigger>
      <AppTooltipContent>
        <p>{tooltip}</p>
      </AppTooltipContent>
    </AppTooltipRoot>
  </AppTooltipProvider>
);
