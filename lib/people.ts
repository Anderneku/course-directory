import { images } from "@/lib/images";

export type Person = {
  id: string;
  src: string;
  alt: string;
  firstName: string;
  lastName: string;
  nickname: string;
  details: {
    label: string;
    value: string;
  }[];
  photos: {
    src: string;
    alt: string;
  }[];
};

const profileDetails: Record<
  string,
  Omit<Person, "id" | "src" | "alt">
> = {
  "1": {
    firstName: "Alex",
    lastName: "Morgan",
    nickname: "Al",
    details: [
      { label: "Hobbies", value: "Photography, hiking, and reading" },
      { label: "Interests", value: "Design, technology, and travel" },
      { label: "About", value: "Always curious and happy to meet new people." },
    ],
    photos: [],
  },
  "2": {
    firstName: "Jordan",
    lastName: "Lee",
    nickname: "J",
    details: [
      { label: "Hobbies", value: "Basketball and music" },
      { label: "Interests", value: "Software and gaming" },
      { label: "About", value: "Enjoys building things and learning together." },
    ],
    photos: [],
  },
  "3": {
    firstName: "Taylor",
    lastName: "Kim",
    nickname: "TK",
    details: [
      { label: "Hobbies", value: "Drawing and cooking" },
      { label: "Interests", value: "Art, science, and culture" },
      { label: "About", value: "Usually exploring a new creative project." },
    ],
    photos: [],
  },
  "4": {
    firstName: "Casey",
    lastName: "Rivera",
    nickname: "Case",
    details: [
      { label: "Hobbies", value: "Running and photography" },
      { label: "Interests", value: "Nature and web development" },
      { label: "About", value: "Likes a challenge and a good conversation." },
    ],
    photos: [],
  },
  "5": {
    firstName: "Morgan",
    lastName: "Chen",
    nickname: "Mo",
    details: [
      { label: "Hobbies", value: "Chess and reading" },
      { label: "Interests", value: "Artificial intelligence and puzzles" },
      { label: "About", value: "Curious about how things work." },
    ],
    photos: [],
  },
  "6": {
    firstName: "Jamie",
    lastName: "Patel",
    nickname: "Jay",
    details: [
      { label: "Hobbies", value: "Football and films" },
      { label: "Interests", value: "Technology and entrepreneurship" },
      { label: "About", value: "Always up for learning something new." },
    ],
    photos: [],
  },
  "7": {
    firstName: "Riley",
    lastName: "Brooks",
    nickname: "Ry",
    details: [
      { label: "Hobbies", value: "Singing and cycling" },
      { label: "Interests", value: "Music and user experience" },
      { label: "About", value: "Brings a creative perspective to every team." },
    ],
    photos: [],
  },
  "8": {
    firstName: "Avery",
    lastName: "Wright",
    nickname: "Ave",
    details: [
      { label: "Hobbies", value: "Swimming and baking" },
      { label: "Interests", value: "Health, science, and design" },
      { label: "About", value: "Enjoys making ideas feel approachable." },
    ],
    photos: [],
  },
  "9": {
    firstName: "Quinn",
    lastName: "Davis",
    nickname: "Q",
    details: [
      { label: "Hobbies", value: "Gaming and sketching" },
      { label: "Interests", value: "Computers and digital art" },
      { label: "About", value: "A problem solver with a playful side." },
    ],
    photos: [],
  },
  "10": {
    firstName: "Skylar",
    lastName: "Evans",
    nickname: "Sky",
    details: [
      { label: "Hobbies", value: "Dance and volunteering" },
      { label: "Interests", value: "Community and technology" },
      { label: "About", value: "Believes the best work happens together." },
    ],
    photos: [],
  },
  me: {
    firstName: "Your",
    lastName: "Name",
    nickname: "",
    details: [
      { label: "Hobbies", value: "" },
      { label: "Interests", value: "" },
      { label: "About", value: "" },
    ],
    photos: [],
  },
};

export const people: Person[] = images.map((image, index) => ({
  ...image,
  ...(profileDetails[image.id] ?? {
    firstName: "Course mate",
    lastName: `${index + 1}`,
    nickname: "",
    details: [],
    photos: [],
  }),
}));

export function getPersonById(id: string) {
  return people.find((person) => person.id === id);
}
