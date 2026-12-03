import { useEffect } from "react";
import { APP_NAME } from "@grocery/shared";

export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);
}
