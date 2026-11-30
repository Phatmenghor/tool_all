export const getStatusColor = (status: string) => {
  switch (status?.toUpperCase()) {
    case "ACTIVE":
    case "PUBLISHED":
      return "bg-green-50 text-green-700 border-green-200";
    case "DRAFT":
      return "bg-amber-50 text-amber-700 border-amber-200";
    case "ARCHIVED":
    case "INACTIVE":
      return "bg-gray-50 text-gray-700 border-gray-200";
    default:
      return "bg-gray-50 text-gray-700 border-gray-200";
  }
};

export const getUserRoleColor = (role: string): string => {
  switch (role?.toUpperCase()) {
    case "ADMIN":
      return "bg-purple-50 text-purple-700 border-purple-300";
    case "EDITOR":
      return "bg-blue-50 text-blue-700 border-blue-300";
    default:
      return "bg-green-50 text-green-700 border-green-300";
  }
};
