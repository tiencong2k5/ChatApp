// =========================
// conversation_members : bảng trung gian thành viên cuộc trò chuyện, lk user với conversation
// =========================

export type ConversationRole =
  | "owner"
  | "admin"
  | "member";

export interface ConversationMember {
  id: string; // PK 

  conversationId: string;
  userId: string;

  role: ConversationRole; // vai trò trong phòng

  joinedAt: Date;
  leftAt: Date | null;

  lastReadMessageId: string | null;

  isMuted: boolean; // có tắt thông báo hay không
  isPinned: boolean; // có ghim cuộc trò chuyện hay không
}