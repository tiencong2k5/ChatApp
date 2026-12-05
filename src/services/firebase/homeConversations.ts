import { onValue, ref } from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import type { RealtimeUser } from '../../types/realtimeUser.type';
import { database } from './firebaseConfig';
import { subscribeToUsers } from './users';

interface ConversationRecord {
  id?: string;
  members?: Record<string, boolean>;
  lastMessage?: {
    text?: string;
    senderId?: string;
    type?: string;
    createdAt?: number | string;
  } | null;
  unreadCount?: Record<string, number>;
  updatedAt?: number | string;
}

export interface HomeConversation {
  id: string;
  receiverId: string;
  name: string;
  avatarUrl: string | null;
  lastMessage: string;
  updatedAt: number;
  unreadCount: number;
}

const toTimestamp = (value: number | string | undefined) => {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    const numeric = Number(value);
    return Number.isNaN(numeric) ? Date.parse(value) || 0 : numeric;
  }
  return 0;
};

const getLastMessageText = (lastMessage: ConversationRecord['lastMessage']) => {
  if (!lastMessage) {
    return 'Chưa có tin nhắn';
  }

  if (lastMessage.type === 'location') {
    return '📍 Đã chia sẻ vị trí';
  }

  return lastMessage.text || 'Chưa có tin nhắn';
};

export const subscribeToHomeConversations = (
  currentUid: string,
  onConversations: (conversations: HomeConversation[]) => void,
  onError: (error: Error) => void,
): Unsubscribe => {
  let conversationRecords: Record<string, ConversationRecord | null> = {};
  let users: RealtimeUser[] = [];
  let hasConversations = false;
  let hasUsers = false;

  const publish = () => {
    if (!hasConversations || !hasUsers) {
      return;
    }

    const usersById = new Map(users.map(user => [user.uid, user]));
    const conversations = Object.entries(conversationRecords).flatMap(([id, record]) => {
      if (!record?.members?.[currentUid]) {
        return [];
      }

      const memberIds = Object.entries(record.members)
        .filter(([, isMember]) => isMember)
        .map(([memberUid]) => memberUid);
      if (memberIds.length !== 2) {
        return [];
      }

      const receiverId = memberIds.find(memberUid => memberUid !== currentUid);
      if (!receiverId) {
        return [];
      }

      const receiver = usersById.get(receiverId);
      const lastMessage = record.lastMessage;
      const timestamp = toTimestamp(lastMessage?.createdAt) || toTimestamp(record.updatedAt);

      return [{
        id,
        receiverId,
        name: receiver?.fullName || receiver?.email || 'Người dùng',
        avatarUrl: receiver?.avatar || null,
        lastMessage: getLastMessageText(lastMessage),
        updatedAt: timestamp,
        unreadCount: Math.max(0, record.unreadCount?.[currentUid] || 0),
      }];
    });

    conversations.sort((left, right) => right.updatedAt - left.updatedAt);
    onConversations(conversations);
  };

  const unsubscribeConversations = onValue(
    ref(database, 'conversations'),
    snapshot => {
      conversationRecords =
        snapshot.val() as Record<string, ConversationRecord | null> | null ?? {};
      hasConversations = true;
      publish();
    },
    onError,
  );
  const unsubscribeUsers = subscribeToUsers(
    nextUsers => {
      users = nextUsers;
      hasUsers = true;
      publish();
    },
    onError,
  );

  return () => {
    unsubscribeConversations();
    unsubscribeUsers();
  };
};
