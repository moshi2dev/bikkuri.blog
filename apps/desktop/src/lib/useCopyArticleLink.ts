import { useToast } from "primevue/usetoast";
import { createArticleLink } from "./articleLinks";

export function useCopyArticleLink() {
  const toast = useToast();
  return async (address: string, relay: string) => {
    try {
      await navigator.clipboard.writeText(createArticleLink(address, relay));
      toast.add({ severity: "success", summary: "共有リンクをコピーしました", life: 3500 });
    } catch {
      toast.add({ severity: "error", summary: "共有リンクをコピーできませんでした", life: 5000 });
    }
  };
}
