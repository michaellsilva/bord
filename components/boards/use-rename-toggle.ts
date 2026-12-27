import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Abre e fecha um formulário de renomear que toma o lugar do botão. Ao fechar,
 * o foco volta para o botão que abriu (`triggerRef`).
 */
export function useRenameToggle(triggerRef: RefObject<HTMLElement | null>) {
  const [isRenaming, setIsRenaming] = useState(false);
  const shouldRestoreFocus = useRef(false);

  useEffect(() => {
    if (!isRenaming && shouldRestoreFocus.current) {
      shouldRestoreFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [isRenaming, triggerRef]);

  function openRename() {
    setIsRenaming(true);
  }

  function closeRename() {
    shouldRestoreFocus.current = true;
    setIsRenaming(false);
  }

  return { isRenaming, openRename, closeRename };
}
