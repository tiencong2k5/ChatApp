// =========================
// users
// =========================

export type UserStatus =
  | "active"
  | "inactive"
  | "blocked"
  | "deleted";

export interface User {
  id: string; // UUID
  username: string;
  email: string | null;
  passwordHash: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  status: UserStatus;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}