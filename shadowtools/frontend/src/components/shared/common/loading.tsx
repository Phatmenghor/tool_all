/** Loading state for the shared/common routes. */
import { Loader2 } from "lucide-react";

const Loading = () => (
  <div className="flex items-center justify-center py-12">
    <Loader2 className="h-8 w-8 animate-spin text-primary motion-reduce:animate-none" />
  </div>
);

export default Loading;
