export const getStatusColor = (status: string) => {
  switch (status?.toUpperCase()) {
    case "ACTIVE":
    case "PUBLISHED":
      return "bg-success/10 text-success border-success/25";
    case "DRAFT":
      return "bg-warning/10 text-warning border-warning/25";
    case "ARCHIVED":
    case "INACTIVE":
      return "bg-muted text-muted-foreground border-border";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
};

export const getUserRoleColor = (role: string): string => {
  switch (role?.toUpperCase()) {
    case "ADMIN":
      return "bg-primary/10 text-primary border-primary/25";
    case "EDITOR":
      return "bg-info/10 text-info border-info/25";
    default:
      return "bg-success/10 text-success border-success/25";
  }
};
