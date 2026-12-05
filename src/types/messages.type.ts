// =========================
// messages : lưu  trữ các tin nhắn trong cuộc trò chuyện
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

  content: string | null; // nội dung tin nhắn 

  messageType: MessageType;

  replyToMessageId: string | null; // uuid của tin nhắn mà người dùng đang trả lời (reply)
  createdAt: Date; // thời gian gửi tin nhắn

  editedAt: Date | null; // thời gian chỉnh sửa tin nhắn, nếu chưa chỉnh sửa thì là null

  deletedAt: Date | null;// thời gian xóa tin nhắn, nếu chưa xóa thì là null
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