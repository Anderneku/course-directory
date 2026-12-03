
"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { AlertCircle, LoaderCircle } from "lucide-react";
import { usePathname } from "next/navigation";

import { Navbar } from "@/components/navbar";
import { Button } from "@/components/ui/button";
import {
  AccessShell,
  CourseFormCallout,
} from "@/components/telegram/access-shell";
import { ClaimCodeForm } from "@/components/telegram/claim-code-form";
import { TelegramAuthProvider } from "@/components/telegram/telegram-auth-context";

type SessionStatus =
  | "loading"
  | "needs_link"
  | "linked"
  | "not_member"
  | "error";

type Props = {
  children: ReactNode;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function TelegramAccessGate({ children }: Props) {
  const pathname = usePathname();
  const isProfilePage = pathname === "/profile";
  const [status, setStatus] = useState<SessionStatus>("loading");
  const [initData, setInitData] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!isProfilePage) {
      const webApp = window.Telegram?.WebApp;
      webApp?.ready();
      webApp?.expand();
      return;
    }

    let isCancelled = false;
    const controller = new AbortController();

    const timerId = window.setTimeout(() => {
      setStatus("loading");
      setErrorMessage("");
      setInitData("");

      const webApp = window.Telegram?.WebApp;
      const data = webApp?.initData;

      if (!data) {
        setErrorMessage(
          "Open this directory through the course Telegram Mini App and try again.",
        );
        setStatus("error");
        return;
      }

      webApp.ready();
      webApp.expand();

      setInitData(data);

      async function verifySession() {
        try {
          const response = await fetch("/api/telegram/session", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ initData: data }),
            cache: "no-store",
            signal: controller.signal,
          });

          const result: unknown = await response.json();

          if (
            !response.ok ||
            !isRecord(result) ||
            result.success !== true ||
            (
              result.status !== "needs_link" &&
              result.status !== "linked" &&
              result.status !== "not_member"
            )
          ) {
            throw new Error(
              isRecord(result) && typeof result.message === "string"
                ? result.message
                : "Session verification failed.",
            );
          }

          if (!isCancelled) {
            setErrorMessage("");
            setStatus(result.status);
          }
        } catch (error) {
          if (isCancelled || controller.signal.aborted) {
            return;
          }

          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Unable to verify your Telegram account.",
          );

          setStatus("error");
        }
      }

      void verifySession();
    }, 0);

    return () => {
      isCancelled = true;
      controller.abort();
      window.clearTimeout(timerId);
    };
  }, [isProfilePage, retryCount]);

  if (!isProfilePage) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <aside className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6">
          <CourseFormCallout />
        </aside>
        {children}

        <Suspense
          fallback={
            <nav
              aria-hidden="true"
              className="h-16 shrink-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)]"
            />
          }
        >
          <Navbar />
        </Suspense>
      </div>
    );
  }

  // 1. Authentication is still being checked.
  if (status === "loading") {
    return (
      <AccessShell badge="Verifying">
        <div className="flex flex-col items-center gap-4 text-center">
          <LoaderCircle
            aria-hidden="true"
            className="size-8 animate-spin text-primary"
          />

          <p className="text-sm text-muted-foreground">
            Verifying your Telegram account...
          </p>
        </div>
      </AccessShell>
    );
  }

  // 2. Telegram user is not in the course group.
  if (status === "not_member") {
    return (
      <AccessShell badge="Group membership required">
        <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 text-center">
          <AlertCircle
            aria-hidden="true"
            className="size-10 text-destructive"
          />

          <h1 className="text-xl font-semibold">
            Group membership required
          </h1>

          <p className="text-sm text-muted-foreground">
            Join the course Telegram group to access the directory.
          </p>
        </div>
      </AccessShell>
    );
  }

  // 3. Telegram user is a group member but has not linked their account.
  if (status === "needs_link") {
    return (
      <ClaimCodeForm
        initData={initData}
        onLinked={() => setStatus("linked")}
      />
    );
  }

  // 4. Something went wrong during verification.
  if (status === "error") {
    return (
      <AccessShell badge="Verification needed">
        <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 text-center">
          <AlertCircle
            aria-hidden="true"
            className="size-10 text-destructive"
          />

          <h1 className="text-xl font-semibold">
            Unable to verify your account
          </h1>

          <p className="text-sm text-muted-foreground">
            {errorMessage ||
              "Open this directory through Telegram and try again."}
          </p>

          <Button
            className="mt-3"
            onClick={() => {
              setStatus("loading");
              setRetryCount((current) => current + 1);
            }}
            type="button"
          >
            Try again
          </Button>
        </div>
      </AccessShell>
    );
  }

  // 5. Student is authenticated. Render whichever page they requested.
  return (
    <TelegramAuthProvider initData={initData}>
      <div className="flex min-h-0 flex-1 flex-col">
        <aside className="mx-auto w-full max-w-6xl px-4 pt-3 sm:px-6">
          <CourseFormCallout />
        </aside>
        {children}

        <Suspense
          fallback={
            <nav
              aria-hidden="true"
              className="h-16 shrink-0 border-t bg-background/95 pb-[env(safe-area-inset-bottom)]"
            />
          }
        >
          <Navbar />
        </Suspense>
      </div>
    </TelegramAuthProvider>
  );
}
