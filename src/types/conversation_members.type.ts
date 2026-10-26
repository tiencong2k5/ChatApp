// =========================
// conversation_members
// =========================

export type ConversationRole =
  | "owner"
  | "admin"
  | "member";

export interface ConversationMember {
  id: string;

  conversationId: string;
  userId: string;

  role: ConversationRole;

  joinedAt: Date;
  leftAt: Date | null;

  lastReadMessageId: string | null;

  isMuted: boolean;
  isPinned: boolean;
}