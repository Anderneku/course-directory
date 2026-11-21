import { PageTransition } from "@/app/page-transition";
import { ProfileEditor } from "@/components/profileEditor";
import { people } from "@/lib/people";
import { notFound } from "next/navigation";

export default function ProfileEditorPage() {
  const profile = people.find((person) => person.id === "me");
  if (!profile) notFound();

  return (
    <PageTransition>
      <ProfileEditor initialProfile={profile} />
    </PageTransition>
  );
}
