export type UserRole = "user" | "admin";

export type Me = {
  login: string;
  role: UserRole;
  created_at: string;
};

export type Book = {
  id: string;
  name: string;
  description: string;
  publisher: string;
  created_at: string;
};
