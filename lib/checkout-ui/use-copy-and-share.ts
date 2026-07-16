"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type CopyStatus = "idle" | "copied" | "error";

type ShareData = {
  title: string;
  text: string;
};

type UseCopyAndShareOptions = {
  copyResetMs?: number;
};

function isAbortError(error: unknown) {
  return typeof error === "object" && error !== null && "name" in error && error.name === "AbortError";
}

function subscribeMounted() {
  return () => {};
}

function getShareSupportedSnapshot() {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

function getServerShareSupportedSnapshot() {
  return false;
}

export function useCopyAndShare(
  getUrl: () => string,
  shareData: ShareData,
  { copyResetMs = 2000 }: UseCopyAndShareOptions = {},
) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");
  const [copyError, setCopyError] = useState("");
  const [shareError, setShareError] = useState("");
  const copyResetTimeoutRef = useRef<number | null>(null);
  // navigator.share is client-only, so the false server snapshot keeps hydration stable until the browser can report support.
  const shareSupported = useSyncExternalStore(
    subscribeMounted,
    getShareSupportedSnapshot,
    getServerShareSupportedSnapshot,
  );

  useEffect(() => {
    return () => {
      if (copyResetTimeoutRef.current !== null) {
        window.clearTimeout(copyResetTimeoutRef.current);
      }
    };
  }, []);

  const copy = useCallback(async () => {
    if (copyResetTimeoutRef.current !== null) {
      window.clearTimeout(copyResetTimeoutRef.current);
      copyResetTimeoutRef.current = null;
    }

    setCopyStatus("idle");
    setCopyError("");
    setShareError("");

    try {
      await navigator.clipboard.writeText(getUrl());
      setCopyStatus("copied");

      copyResetTimeoutRef.current = window.setTimeout(() => {
        setCopyStatus("idle");
        copyResetTimeoutRef.current = null;
      }, copyResetMs);
    } catch (error) {
      setCopyStatus("error");
      setCopyError(error instanceof Error ? error.message : "Unable to copy resume link.");
    }
  }, [copyResetMs, getUrl]);

  const share = useCallback(async () => {
    setCopyError("");
    setShareError("");

    try {
      await navigator.share({
        ...shareData,
        url: getUrl(),
      });
    } catch (error) {
      if (isAbortError(error)) {
        // Closing the native share sheet is an ordinary cancel action, not a checkout error.
        return;
      }

      setShareError(error instanceof Error ? error.message : "Unable to share resume link.");
    }
  }, [getUrl, shareData]);

  return {
    shareSupported,
    copyStatus,
    copyError,
    copy,
    shareError,
    share,
  };
}
