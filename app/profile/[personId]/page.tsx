import { Suspense } from "react";
import { PageTransition } from "@/app/page-transition";
import { PersonProfileView } from "@/components/personProfileView";
import { getPersonById, people } from "@/lib/people";
import { notFound } from "next/navigation";

type PersonPageProps = {
  params: Promise<{ personId: string }>;
};

export function generateStaticParams() {
  return people.map((person) => ({ personId: person.id }));
}

export default function PersonProfilePage({ params }: PersonPageProps) {
  return (
    <PageTransition>
      <Suspense fallback={<ProfileLoading />}>
        <PersonProfile params={params} />
      </Suspense>
    </PageTransition>
  );
}

async function PersonProfile({ params }: PersonPageProps) {
  const { personId } = await params;
  const person = getPersonById(personId);

  if (!person) notFound();

  return <PersonProfileView initialPerson={person} />;
}

function ProfileLoading() {
  return (
    <main className="min-h-0 flex-1 overflow-y-auto p-4 text-primary-foreground">
      <div className="mx-auto w-full max-w-4xl rounded-2xl bg-card p-6 text-muted-foreground shadow-2xl shadow-black">
        Loading profile...
      </div>
    </main>
  );
}
