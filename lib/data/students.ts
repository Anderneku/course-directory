import "server-only";

import { supabaseAdmin } from "@/lib/supabase/admin";
import type { StudentProfile } from "@/lib/studentProfile";

type StudentPhotoRow = {
  id: string;
  photo_type: "profile" | "additional";
  storage_path: string;
  sort_order: number;
};

type StudentRelation = {
  id: string;
  full_name: string;
  student_photos: StudentPhotoRow[] | null;
};

type StudentProfileRow = StudentProfile & {
  students: StudentRelation | StudentRelation[];
};

export type DirectoryPhoto = StudentPhotoRow & {
  url: string;
};

export type DirectoryStudent = StudentProfile & {
  id: string;
  full_name: string;
  photos: DirectoryPhoto[];
};

const studentSelection = `
  student_id,
  display_name,
  bio,
  personality_traits,
  hobbies,
  free_time_activities,
  sports,
  music_genres,
  music_artists,
  favourite_media,
  conversation_topics,
  interesting_fact,
  wants_to_try,
  social_personality,
  ideal_free_day,
  passion,
  preferred_group_activities,
  preferred_conversation_topics,
  meeting_preference,
  is_visible,
  created_at,
  updated_at,
  students!inner (
    id,
    full_name,
    student_photos (
      id,
      photo_type,
      storage_path,
      sort_order
    )
  )
`;


async function mapStudentProfile(
  profile: StudentProfileRow,
  includeAdditionalPhotos = true,
): Promise<DirectoryStudent> {
  const student = Array.isArray(profile.students)
    ? profile.students[0]
    : profile.students;

  if (!student) {
    throw new Error(
      `Student record missing for profile ${profile.student_id}.`,
    );
  }

  // The directory only needs profile pictures.
  // Individual profile pages can request all photos.
  const selectedPhotos = (student.student_photos ?? []).filter(
    (photo) =>
      photo.photo_type === "profile" ||
      (includeAdditionalPhotos && photo.photo_type === "additional"),
  );

  const photos = await Promise.all(
    selectedPhotos.map(async (photo) => {
      const { data, error } = await supabaseAdmin.storage
        .from("student-photos")
        .createSignedUrl(photo.storage_path, 6 * 60 * 60);

      if (error || !data) {
        console.error(`Failed to sign student photo ${photo.id}:`, {
          message: error?.message,
          name: error?.name,
        });

        throw new Error("Unable to load a student profile photo.");
      }

      return {
        ...photo,
        url: data.signedUrl,
      };
    }),
  );

  const studentProfile: StudentProfile = {
    student_id: profile.student_id,
    display_name: profile.display_name,
    bio: profile.bio,
    personality_traits: profile.personality_traits,
    hobbies: profile.hobbies,
    free_time_activities: profile.free_time_activities,
    sports: profile.sports,
    music_genres: profile.music_genres,
    music_artists: profile.music_artists,
    favourite_media: profile.favourite_media,
    conversation_topics: profile.conversation_topics,
    interesting_fact: profile.interesting_fact,
    wants_to_try: profile.wants_to_try,
    social_personality: profile.social_personality,
    ideal_free_day: profile.ideal_free_day,
    passion: profile.passion,
    preferred_group_activities: profile.preferred_group_activities,
    preferred_conversation_topics: profile.preferred_conversation_topics,
    meeting_preference: profile.meeting_preference,
    is_visible: profile.is_visible,
    created_at: profile.created_at,
    updated_at: profile.updated_at,
  };

  return {
    ...studentProfile,
    id: student.id,
    full_name: student.full_name,
    photos,
  };
}


export async function getStudentDirectory(): Promise<DirectoryStudent[]> {
  const { data, error } = await supabaseAdmin
    .from("student_profiles")
    .select(studentSelection)
    .eq("is_visible", true)
    .order("display_name", { ascending: true });

  if (error) {
    console.error("Failed to fetch student directory:", {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw new Error("Unable to load the student directory.");
  }

  return Promise.all(
    (data as unknown as StudentProfileRow[]).map((profile) =>
      mapStudentProfile(profile, false),
    ),
  );
}

export async function getStudentById(
  studentId: string,
): Promise<DirectoryStudent | null> {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      studentId,
    )
  ) {
    return null;
  }

  const { data, error } = await supabaseAdmin
    .from("student_profiles")
    .select(studentSelection)
    .eq("student_id", studentId)
    .eq("is_visible", true)
    .maybeSingle();

  if (error) {
    console.error(`Failed to fetch student profile ${studentId}:`, {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw new Error("Unable to load this student profile.");
  }

  return data
    ? mapStudentProfile(data as unknown as StudentProfileRow)
    : null;
}
