import { images } from "@/lib/images";
import type { StudentProfile } from "@/lib/studentProfile";

export type {
  MeetingPreference,
  SocialPersonality,
  StudentProfile,
} from "@/lib/studentProfile";

export type Person = StudentProfile & {
  id: string;
  src: string;
  alt: string;
  photos: {
    src: string;
    alt: string;
  }[];
};

function createEmptyProfile(
  studentId: string,
  displayName: string,
  isVisible: boolean,
): StudentProfile {
  return {
    student_id: studentId,
    display_name: displayName,
    bio: "",
    personality_traits: "",
    hobbies: [],
    free_time_activities: "",
    sports: [],
    music_genres: [],
    music_artists: "",
    favourite_media: "",
    conversation_topics: "",
    interesting_fact: "",
    wants_to_try: "",
    social_personality: null,
    ideal_free_day: "",
    passion: "",
    preferred_group_activities: [],
    preferred_conversation_topics: [],
    meeting_preference: null,
    is_visible: isVisible,
  };
}

const profileDetails: Record<string, Partial<StudentProfile>> = {
  "1": {
    display_name: "Alex Morgan",
    bio: "Always curious and happy to meet new people.",
    hobbies: ["Photography", "Hiking", "Reading"],
    free_time_activities: "Exploring new places and taking photos",
    music_genres: ["Indie", "Afrobeats"],
    conversation_topics: "Design, technology, and travel",
    social_personality: "Somewhere in between",
  },
  "2": {
    display_name: "Jordan Lee",
    bio: "Enjoys building things and learning together.",
    hobbies: ["Basketball", "Music"],
    sports: ["Basketball"],
    music_genres: ["Hip-hop", "R&B"],
    conversation_topics: "Software and gaming",
  },
  "3": {
    display_name: "Taylor Kim",
    bio: "Usually exploring a new creative project.",
    hobbies: ["Drawing", "Cooking"],
    conversation_topics: "Art, science, and culture",
  },
  "4": {
    display_name: "Casey Rivera",
    bio: "Likes a challenge and a good conversation.",
    hobbies: ["Running", "Photography"],
    sports: ["Running"],
    conversation_topics: "Nature and web development",
  },
  "5": {
    display_name: "Morgan Chen",
    bio: "Curious about how things work.",
    hobbies: ["Chess", "Reading"],
    conversation_topics: "Artificial intelligence and puzzles",
  },
  "6": {
    display_name: "Jamie Patel",
    bio: "Always up for learning something new.",
    hobbies: ["Football", "Films"],
    sports: ["Football"],
    conversation_topics: "Technology and entrepreneurship",
  },
  "7": {
    display_name: "Riley Brooks",
    bio: "Brings a creative perspective to every team.",
    hobbies: ["Singing", "Cycling"],
    music_genres: ["Pop", "Soul"],
    conversation_topics: "Music and user experience",
  },
  "8": {
    display_name: "Avery Wright",
    bio: "Enjoys making ideas feel approachable.",
    hobbies: ["Swimming", "Baking"],
    sports: ["Swimming"],
    conversation_topics: "Health, science, and design",
  },
  "9": {
    display_name: "Quinn Davis",
    bio: "A problem solver with a playful side.",
    hobbies: ["Gaming", "Sketching"],
    conversation_topics: "Computers and digital art",
  },
  "10": {
    display_name: "Skylar Evans",
    bio: "Believes the best work happens together.",
    hobbies: ["Dance", "Volunteering"],
    conversation_topics: "Community and technology",
  },
  me: {
    display_name: "Your Name",
    is_visible: false,
  },
};

export const people: Person[] = images.map((image, index) => {
  const defaultProfile = createEmptyProfile(
    image.id,
    `Course mate ${index + 1}`,
    true,
  );
  const profile = {
    ...defaultProfile,
    ...profileDetails[image.id],
  };

  return {
    ...profile,
    ...image,
    id: image.id,
    photos: [],
  };
});

export function getPersonById(id: string) {
  return people.find((person) => person.id === id);
}
