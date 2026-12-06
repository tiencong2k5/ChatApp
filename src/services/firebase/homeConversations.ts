import { onValue, ref } from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import type { RealtimeUser } from '../../types/realtimeUser.type';
import { database } from './firebaseConfig';
import { subscribeToUsers } from './users';

interface ConversationRecord {
  id?: string;
  type?: 'direct' | 'group';
  name?: string;
  members?: Record<string, boolean>;
  lastMessage?: {
    id?: string;
    text?: string;
    senderId?: string;
    senderName?: string;
    type?: string;
    createdAt?: number | string;
    recalled?: boolean;
  } | null;
  lastMessageId?: string;
  unreadCount?: Record<string, number>;
  updatedAt?: number | string;
}

export interface HomeConversation {
  id: string;
  type: 'direct' | 'group';
  receiverId: string | null;
  memberIds: string[];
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
  if (lastMessage.recalled) {
    return 'Tin nhắn đã được thu hồi';
  }
  if (lastMessage.type === 'image') {
    return '📷 Hình ảnh';
  }
  if (lastMessage.type === 'location') {
    return '📍 Vị trí';
  }
  return lastMessage.text || 'Chưa có tin nhắn';
};

export const subscribeToHomeConversations = (
  currentUid: string,
  onConversations: (conversations: HomeConversation[]) => void,
  onError: (error: Error) => void,
): Unsubscribe => {
  const conversationIds = new Set<string>();
  const conversationRecords = new Map<string, ConversationRecord | null>();
  const conversationUnsubscribers = new Map<string, Unsubscribe>();
  let users: RealtimeUser[] = [];
  let hasIndex = false;
  let hasUsers = false;

  const publish = () => {
    if (!hasIndex || !hasUsers) {
      return;
    }

    const usersById = new Map(users.map(user => [user.uid, user]));
    const conversations = [...conversationIds].flatMap(id => {
      const record = conversationRecords.get(id);
      if (!record?.members?.[currentUid]) {
        return [];
      }

      const memberIds = Object.entries(record.members)
        .filter(([, isMember]) => isMember)
        .map(([memberUid]) => memberUid);
      if (memberIds.length < 2) {
        return [];
      }

      const type: HomeConversation['type'] =
        record.type === 'group' || memberIds.length > 2 ? 'group' : 'direct';
      const receiverId = memberIds.find(memberUid => memberUid !== currentUid) || null;
      const receiver = receiverId ? usersById.get(receiverId) : undefined;
      const lastMessage = record.lastMessage;
      const timestamp = toTimestamp(record.updatedAt) || toTimestamp(lastMessage?.createdAt);

      return [{
        id,
        type,
        receiverId: type === 'direct' ? receiverId : null,
        memberIds,
        name: type === 'group'
          ? record.name || `Nhóm (${memberIds.length})`
          : receiver?.fullName || receiver?.email || 'Người dùng',
        avatarUrl: type === 'direct' ? receiver?.avatar || null : null,
        lastMessage: getLastMessageText(lastMessage),
        updatedAt: timestamp,
        unreadCount: Math.max(0, record.unreadCount?.[currentUid] || 0),
      }];
    });

    conversations.sort((left, right) => right.updatedAt - left.updatedAt);
    onConversations(conversations);
  };

  const unsubscribeIndex = onValue(
    ref(database, `userChats/${currentUid}`),
    snapshot => {
      const index = snapshot.val() as Record<string, boolean> | null;
      const nextIds = new Set(
        Object.entries(index ?? {})
          .filter(([, included]) => included)
          .map(([id]) => id),
      );

      conversationIds.forEach(id => {
        if (!nextIds.has(id)) {
          conversationUnsubscribers.get(id)?.();
          conversationUnsubscribers.delete(id);
          conversationRecords.delete(id);
          conversationIds.delete(id);
        }
      });

      nextIds.forEach(id => {
        if (conversationIds.has(id)) {
          return;
        }
        conversationIds.add(id);
        conversationUnsubscribers.set(id, onValue(
          ref(database, `conversations/${id}`),
          conversationSnapshot => {
            conversationRecords.set(
              id,
              conversationSnapshot.val() as ConversationRecord | null,
            );
            publish();
          },
          onError,
        ));
      });
      hasIndex = true;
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
    unsubscribeIndex();
    unsubscribeUsers();
    conversationUnsubscribers.forEach(unsubscribe => unsubscribe());
    conversationUnsubscribers.clear();
  };
};
