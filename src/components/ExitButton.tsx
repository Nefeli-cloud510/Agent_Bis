"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleX, LoaderCircle } from "lucide-react";
import { CONSENT_CONTENT } from "@/config/content";
import {
  clearStudyStorage,
  flushActivityNow,
} from "@/lib/study-events";

export default function ExitButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (pending) return;
    setOpen(false);
    setError(null);
  };

  const exit = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    flushActivityNow();
    try {
      const response = await fetch("/api/exit", { method: "POST" });
      if (!response.ok) {
        setError("退出请求未送达，请检查网络后重试。");
        return;
      }
      clearStudyStorage();
      router.push("/exited");
    } catch {
      setError("退出请求未送达，请检查网络后重试。");
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn-ghost"
        onClick={() => setOpen(true)}
        aria-label="退出实验"
      >
        <CircleX size={17} aria-hidden />
        <span>退出实验</span>
      </button>

      {open ? (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div
            className="confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-dialog-title"
          >
            <h2 id="exit-dialog-title">退出实验</h2>
            <p>{CONSENT_CONTENT.exitConfirm}</p>
            {error ? <p className="form-error">{error}</p> : null}
            <div className="confirm-modal-actions">
              <button
                type="button"
                className="btn-ghost"
                onClick={close}
                disabled={pending}
              >
                {CONSENT_CONTENT.continueButton}
              </button>
              <button
                type="button"
                className="btn-danger"
                onClick={exit}
                disabled={pending}
                aria-busy={pending}
              >
                {pending ? (
                  <LoaderCircle size={17} className="animate-spin" aria-hidden />
                ) : null}
                {CONSENT_CONTENT.confirmExitButton}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
