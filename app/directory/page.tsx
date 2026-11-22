import { Suspense } from "react";
import { PageTransition } from "@/app/page-transition";
import { Directory } from "@/components/directory";
import { getStudentDirectory } from "@/lib/data/students";

export default function DirectoryPage() {
  return (
    <PageTransition>
      <Suspense fallback={<DirectoryLoading />}>
        <DirectoryData />
      </Suspense>
    </PageTransition>
  );
}

async function DirectoryData() {
  const students = await getStudentDirectory();
  return <Directory students={students} />;
}

function DirectoryLoading() {
  return (
    <main className="min-h-0 flex-1 p-8 text-center text-muted-foreground">
      Loading student directory...
    </main>
  );
}
