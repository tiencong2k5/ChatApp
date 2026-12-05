// =========================
// conversations : cuộc trò chuyện 
// đại diện cho một phòng chat, có thể là chat cá nhân hoặc chat nhóm.
// =========================

import { MessageType } from "./messages.type";

export type ConversationType = "direct" | "group";

export interface Conversation {
  id: string; // UUID
  type: ConversationType;

  // Chỉ dùng với group
  name: string | null; // tên nhóm
  avatarUrl: string | null;// ảnh nhóm

  createdBy: string; // User.id : người tạo cuộc trò chuyện

  createdAt: Date;
  updatedAt: Date;
}

export interface ConversationPreview {
  id: string;

  type: ConversationType;

  name: string;
  avatarUrl: string | null;

  lastMessage: {
    id: string;
    content: string | null;
    senderId: string;
    createdAt: string;
    messageType: MessageType;
  } | null;

  unreadCount: number;

  memberCount: number;

  updatedAt: string;
}
