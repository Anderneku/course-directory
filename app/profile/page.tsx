import { PageTransition } from "@/app/page-transition";
import { ProfileEditor } from "@/app/profile/profile-editor";

export default function ProfileEditorPage() {
  return (
    <PageTransition>
      <main className="min-h-0 flex-1 overflow-y-auto p-4 text-foreground sm:p-6">
        <ProfileEditor />
      </main>
    </PageTransition>
  );
}
