"use client";

import { useState, type FormEvent } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AccessShell } from "@/components/telegram/access-shell";

type ClaimCodeFormProps = {
  initData: string;
  onLinked: () => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function ClaimCodeForm({ initData, onLinked }: ClaimCodeFormProps) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/telegram/link", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          initData,
          claimCode: code,
        }),
      });

      const result: unknown = await response.json();

      if (
        !response.ok ||
        !isRecord(result) ||
        result.success !== true
      ) {
        setError(
          isRecord(result) && typeof result.message === "string"
            ? result.message
            : "Unable to link your account.",
        );
        return;
      }

      onLinked();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AccessShell badge="Group verified">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-7">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex size-[72px] items-center justify-center rounded-3xl bg-primary/20 text-primary">
            <ShieldCheck aria-hidden="true" className="size-8" />
          </div>
          <h1 className="text-2xl font-semibold sm:text-3xl">
            Connect your account
          </h1>
          <p className="text-sm leading-6 text-muted-foreground sm:text-base">
            You&apos;re almost there. Enter the linking code sent to your
            institutional email to connect your student profile to Telegram.
          </p>
        </div>

        <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
          <div className="flex flex-col gap-2">
            <label
              className="text-sm font-semibold"
              htmlFor="telegram-claim-code"
            >
              Your linking code
            </label>
            <input
              id="telegram-claim-code"
              autoComplete="off"
              autoCapitalize="characters"
              maxLength={39}
              placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
              required
              spellCheck={false}
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              className="h-[68px] w-full rounded-xl border border-primary/30 bg-muted/60 px-4 text-center font-mono text-lg tracking-wider text-primary outline-none transition-colors placeholder:text-primary/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:text-2xl"
              aria-invalid={Boolean(error)}
              aria-describedby="claim-code-help"
            />
            <p id="claim-code-help" className="text-sm text-muted-foreground">
              Enter the 32-character code from your registration email.
            </p>
          </div>

          <div className="flex gap-3 rounded-2xl bg-muted p-4">
            <Mail
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-primary"
            />
            <div className="flex flex-col gap-1">
              <p className="font-semibold">Check your institutional email</p>
              <p className="text-sm leading-5 text-muted-foreground">
                Your linking code was sent to the email address you provided
                when registering.
              </p>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <Button
            className="h-16 w-full rounded-xl text-base font-semibold"
            disabled={loading || !code.trim()}
            type="submit"
          >
            {loading ? "Verifying..." : "Verify and connect account"}
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          Your code expires after 24 hours and can only be used once.
        </p>
      </div>
    </AccessShell>
  );
}
