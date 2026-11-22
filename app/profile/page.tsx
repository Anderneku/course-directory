import Link from "next/link";
import { PageTransition } from "@/app/page-transition";
import { Card } from "@/components/ui/card";

export default function ProfileEditorPage() {
  return (
    <PageTransition>
      <main className="min-h-0 flex-1 overflow-y-auto p-4 text-primary-foreground">
        <div className="mx-auto w-full max-w-2xl">
          <Card className="gap-4 p-6 shadow-2xl shadow-black">
            <h1 className="text-2xl font-semibold">Your profile</h1>
            <p className="text-muted-foreground">
              Profile editing will be available once your account is linked to
              your student record.
            </p>
            <Link
              href="/directory"
              className="inline-flex min-h-10 items-center self-start rounded-xl border border-border px-4 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Browse the directory
            </Link>
          </Card>
        </div>
      </main>
    </PageTransition>
  );
}
