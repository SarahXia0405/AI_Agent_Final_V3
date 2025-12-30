type Person = { name: string; email?: string };

export type CourseDirectoryItem = {
  id: string;
  name: string;
  instructor?: Person;
  teachingAssistant?: Person;
};
