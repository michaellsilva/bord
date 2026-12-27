"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, sendJson } from "@/lib/api-client";

const CHECK_EVERY_MS = 30_000;

type AutoSyncOptions<Result> = {
  /** Endpoint que sincroniza quando recebe um `POST`. */
  endpoint: string;
  /** Última sincronização que deu certo; `null` se nunca houve. */
  lastSyncedAt: string | null;
  /** `false` enquanto não há o que sincronizar (nenhuma conta conectada). */
  enabled: boolean;
  /** Idade a partir da qual os dados são sincronizados de novo. */
  staleAfterMs: number;
  onSynced?: (result: Result) => unknown;
};

/**
 * Mantém a cópia local de um serviço externo em dia enquanto a tela está
 * aberta e visível, e oferece `syncNow` para o botão de sincronizar. Depois de
 * uma tentativa, com ou sem sucesso, a próxima automática espera o intervalo
 * inteiro: uma falha não vira uma rajada de requisições.
 */
export function useAutoSync<Result>({
  endpoint,
  lastSyncedAt,
  enabled,
  staleAfterMs,
  onSynced,
}: AutoSyncOptions<Result>) {
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const isSyncingRef = useRef(false);
  const lastAttemptAt = useRef(0);
  const onSyncedRef = useRef(onSynced);

  useEffect(() => {
    onSyncedRef.current = onSynced;
  }, [onSynced]);

  const syncNow = useCallback(async () => {
    if (isSyncingRef.current) return;

    isSyncingRef.current = true;
    lastAttemptAt.current = Date.now();
    setIsSyncing(true);
    setError(null);

    try {
      const syncResult = await sendJson<Result>(endpoint, "POST");
      setResult(syncResult);
      await onSyncedRef.current?.(syncResult);
    } catch (caughtError) {
      setError(caughtError as ApiError);
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
    }
  }, [endpoint]);

  useEffect(() => {
    if (!enabled) return;

    function syncIfStale() {
      if (document.visibilityState !== "visible") return;

      const now = Date.now();
      const isStale =
        lastSyncedAt === null || now - Date.parse(lastSyncedAt) > staleAfterMs;
      const canTryAgain = now - lastAttemptAt.current > staleAfterMs;

      if (isStale && canTryAgain) void syncNow();
    }

    // Fora do corpo do efeito: a checagem inicial não bloqueia a pintura.
    const firstCheck = setTimeout(syncIfStale, 0);
    const timer = setInterval(syncIfStale, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", syncIfStale);

    return () => {
      clearTimeout(firstCheck);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", syncIfStale);
    };
  }, [enabled, lastSyncedAt, staleAfterMs, syncNow]);

  return { isSyncing, error, result, syncNow };
}
