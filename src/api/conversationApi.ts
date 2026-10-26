import { ConversationPreview } from "../types/conversations.type"
export const conversations = [
  {
    "id": "conv-001",
    "type": "direct",
    "name": "Nguyễn Văn A",
    "avatarUrl": "https://...",
    "lastMessage": {
      "id": "msg-001",
      "content": "Tối nay đi ăn không?",
      "senderId": "user-002",
      "createdAt": "2026-10-21T09:30:00Z"
    },
    "unreadCount": 2,
    "isPinned": true,
    "updatedAt": "2026-10-21T09:30:00Z"
  },
  {
    "id": "conv-002",
    "type": "group",
    "name": "Nhóm React Native",
    "avatarUrl": "https://...",
    "lastMessage": {
      "id": "msg-002",
      "content": "Mọi người check PR nhé",
      "senderId": "user-001",
      "createdAt": "2026-10-21T08:15:00Z"
    },
    "unreadCount": 0,
    "isPinned": false,
    "updatedAt": "2026-10-21T08:15:00Z"
  }
]