export const socialPersonalityOptions = [
  "Definitely an introvert",
  "More introverted than extroverted",
  "Somewhere in between",
  "More extroverted than introverted",
  "Definitely an extrovert",
] as const;

export const meetingPreferenceOptions = [
  "Absolutely!",
  "Sure, I'm open to it.",
  "Maybe, depending on the circumstances.",
  "I'd prefer to just browse the directory.",
] as const;

export type SocialPersonality = (typeof socialPersonalityOptions)[number];
export type MeetingPreference = (typeof meetingPreferenceOptions)[number];

export type StudentProfile = {
  student_id: string;
  display_name: string;
  bio: string;
  personality_traits: string;
  hobbies: string[];
  free_time_activities: string;
  sports: string[];
  music_genres: string[];
  music_artists: string;
  favourite_media: string;
  conversation_topics: string;
  interesting_fact: string;
  wants_to_try: string;
  social_personality: SocialPersonality | null;
  ideal_free_day: string;
  passion: string;
  preferred_group_activities: string[];
  preferred_conversation_topics: string[];
  meeting_preference: MeetingPreference | null;
  is_visible: boolean;
  created_at?: string;
  updated_at?: string;
};
