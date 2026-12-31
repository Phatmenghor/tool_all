/**
 * Responsive field grid, sized by its container rather than the viewport: two columns once two 16rem cells fit,
 * otherwise one, in DOM (tab) order. `items-start` keeps the inputs of a row level when only one shows an error.
 */
export const FORM_GRID = "grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] items-start gap-x-5 gap-y-[1.125rem]";
