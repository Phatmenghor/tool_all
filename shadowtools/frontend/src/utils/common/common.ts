export const indexDisplay = (pageNo?: number, pageSize?: number, index?: number) => {
  return ((pageNo || 1) - 1) * (pageSize || 10) + (index || 1);
};
