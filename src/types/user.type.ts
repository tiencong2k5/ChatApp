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
  bio: string | null; // Tiểu sử người dùng
  status: UserStatus; // Trạng thái tài khoản
  lastSeenAt: Date | null; // Thời gian người dùng hoạt động lần cuối
  createdAt: Date; // Thời gian tạo tài khoản
  updatedAt: Date; // Thời gian cập nhật thông tin tài khoản gần nhất
}