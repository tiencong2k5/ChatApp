
export interface ChatListItem {
  id: string;
  type: "direct" | "group";

  name: string;
  avatarUrl: string | null;

  lastMessage: {
    id: string;
    content: string;
    senderId: string;
    createdAt: string;
  } | null;

  unreadCount: number;

  isPinned: boolean;

  updatedAt: string;
}

export const ChatList : ChatListItem[] = [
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
  },
  {
    "id": "1",
    "type": "direct",
    "name": "Nguyễn Văn A",
    "avatarUrl": "https://i.pravatar.cc/150?img=1",
    "lastMessage": {
      "id": "101",
      "content": "Hello bạn",
      "senderId": "2",
      "createdAt": "2026-10-21T10:00:00Z"
    },
    "unreadCount": 3,
    "isPinned": false,
    "updatedAt": "2026-10-21T10:00:00Z"
  },
  {
    "id": "2",
    "type": "group",
    "name": "React Native Team",
    "avatarUrl": "https://i.pravatar.cc/150?img=2",
    "lastMessage": {
      "id": "102",
      "content": "Deploy thành công rồi",
      "senderId": "1",
      "createdAt": "2026-10-21T09:00:00Z"
    },
    "unreadCount": 0,
    "isPinned": true,
    "updatedAt": "2026-10-21T09:00:00Z"
  }
]