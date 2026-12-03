import type { ReactNode } from "react";
import { UsersRound } from "lucide-react";

type AccessShellProps = {
  badge: string;
  children: ReactNode;
};

export function CourseFormCallout() {
  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted-foreground">
        Haven&apos;t filled out the course directory form yet?
      </p>
      <a
        className="font-semibold text-primary underline underline-offset-4"
        href="https://docs.google.com/forms/d/e/1FAIpQLScd3lWE88Tbn9zdN7f5FfvpGTgh1u3IwXGI5syXWIi9ceWcsA/viewform"
        rel="noopener noreferrer"
        target="_blank"
      >
        Fill it out here
      </a>
    </div>
  );
}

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
        <div className="pt-4">
          <CourseFormCallout />
        </div>
        <div className="flex flex-1 flex-col justify-center py-8">{children}</div>
      </div>
    </main>
  );
}
