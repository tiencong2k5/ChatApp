// =========================
// messages
// =========================

export type MessageType =
  | "text"
  | "image"
  | "video"
  | "file"
  | "audio"
  | "system";

export interface Message {
  id: string;

  conversationId: string;
  senderId: string;

  content: string | null;

  messageType: MessageType;

  replyToMessageId: string | null;

  createdAt: Date;

  editedAt: Date | null;

  deletedAt: Date | null;
}

export interface MessageItem {
  id: string;

  conversationId: string;

  sender: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
  };

  content: string | null;

  messageType: MessageType;

  replyTo?: {
    id: string;
    content: string | null;
    senderName: string;
  };

  createdAt: string;

  editedAt: string | null;

  deletedAt: string | null;

  isMine: boolean;
}