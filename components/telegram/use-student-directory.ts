
"use client";

import { useCallback, useEffect, useState } from "react";

import type { DirectoryStudent } from "@/lib/data/students";
import { directoryResponseSchema } from "@/lib/validation/directory";

type DirectoryState =
  | {
    status: "loading";
    students: DirectoryStudent[];
  }
  | {
    status: "loaded";
    students: DirectoryStudent[];
  }
  | {
    status: "error";
    students: DirectoryStudent[];
    message: string;
  };

export function useStudentDirectory() {
  const [state, setState] = useState<DirectoryState>({
    status: "loading",
    students: [],
  });

  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    const controller = new AbortController();

    async function loadStudents() {
      try {
        const response = await fetch("/api/students", {
          cache: "no-store",
          signal: controller.signal,
        });

        const result: unknown = await response.json();

        // Handle authentication and server errors first.
        if (!response.ok) {
          if (response.status === 503) {
            throw new Error(
              "The directory is temporarily unavailable. Please try again.",
            );
          }

          throw new Error(
            "Unable to load the student directory.",
          );
        }

        // Validate the actual API response.
        const validation = directoryResponseSchema.safeParse(result);

        if (!validation.success) {
          console.error(
            "Invalid student directory API response:",
            validation.error.flatten(),
          );

          throw new Error(
            "The student directory returned unexpected data. Please try again later.",
          );
        }

        // At this point, the response has passed runtime validation.
        const students: DirectoryStudent[] = validation.data.students;

        if (!isCancelled) {
          setState({
            status: "loaded",
            students,
          });
        }
      } catch (error) {
        if (isCancelled || controller.signal.aborted) {
          return;
        }

        setState({
          status: "error",
          students: [],
          message:
            error instanceof Error
              ? error.message
              : "Unable to load the student directory.",
        });
      }
    }

    void loadStudents();

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [retryCount]);

  const retry = useCallback(() => {
    setState({
      status: "loading",
      students: [],
    });

    setRetryCount((count) => count + 1);
  }, []);

  return {
    ...state,
    retry,
  };
}
