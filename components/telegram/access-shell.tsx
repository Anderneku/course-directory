import type { ReactNode } from "react";
import { UsersRound } from "lucide-react";

type AccessShellProps = {
  badge: string;
  children: ReactNode;
};

export function AccessShell({ badge, children }: AccessShellProps) {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto bg-background p-2 text-foreground sm:p-4">
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col rounded-3xl border border-border bg-background px-4 sm:px-6">
        <header className="flex min-h-[72px] items-center justify-between gap-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-primary/20 text-primary">
              <UsersRound aria-hidden="true" className="size-6" />
            </div>
            <span className="text-lg font-semibold">CS Course Directory</span>
          </div>
          <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-medium text-primary">
            {badge}
          </span>
        </header>
        <div className="flex flex-1 flex-col justify-center py-8">{children}</div>
      </div>
    </main>
  );
}
