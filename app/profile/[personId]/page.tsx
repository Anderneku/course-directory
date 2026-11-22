import { Suspense } from "react";
import { PageTransition } from "@/app/page-transition";
import { PersonProfileView } from "@/components/personProfileView";
import { getStudentById } from "@/lib/data/students";
import { notFound } from "next/navigation";

type PersonPageProps = {
  params: Promise<{ personId: string }>;
};

export default function PersonProfilePage({ params }: PersonPageProps) {
  return (
    <PageTransition>
      <Suspense fallback={<ProfileLoading />}>
        <StudentProfile params={params} />
      </Suspense>
    </PageTransition>
  );
}

async function StudentProfile({ params }: PersonPageProps) {
  const { personId } = await params;
  const student = await getStudentById(personId);

  if (!student) notFound();

  return <PersonProfileView student={student} />;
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
