import {
  increment,
  get,
  onValue,
  push,
  ref,
  serverTimestamp,
  update,
} from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import { database } from './firebaseConfig';

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  type: 'text' | 'location';
  text: string;
  latitude?: number;
  longitude?: number;
  createdAt: number;
  seen: boolean;
}

interface SendChatMessageInput {
  conversationId: string;
  senderId: string;
  receiverId: string;
  type: ChatMessage['type'];
  text: string;
  latitude?: number;
  longitude?: number;
}

export const ensureDirectConversation = async (
  conversationId: string,
  firstUid: string,
  secondUid: string,
) => {
  await update(ref(database), {
    [`conversations/${conversationId}/id`]: conversationId,
    [`conversations/${conversationId}/members/${firstUid}`]: true,
    [`conversations/${conversationId}/members/${secondUid}`]: true,
    [`conversations/${conversationId}/unreadCount/${firstUid}`]: 0,
  });
};

export const subscribeToChatMessages = (
  conversationId: string,
  currentUid: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `messages/${conversationId}`),
    snapshot => {
      const records = snapshot.val() as Record<string, Omit<ChatMessage, 'id'> | null> | null;
      const messages = Object.entries(records ?? {})
        .flatMap(([id, message]) => message ? [{ ...message, id }] : [])
        .sort((left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id));

      onMessages(messages);

      const updates: Record<string, unknown> = {};
      messages.forEach(message => {
        if (message.receiverId === currentUid && !message.seen) {
          updates[`messages/${conversationId}/${message.id}/seen`] = true;
        }
      });

      if (Object.keys(updates).length > 0) {
        updates[`conversations/${conversationId}/unreadCount/${currentUid}`] = 0;
        update(ref(database), updates).catch(onError);
      }
    },
    onError,
  );

export const markConversationAsRead = async (
  conversationId: string,
  currentUid: string,
) => {
  const snapshot = await get(ref(database, `messages/${conversationId}`));
  const records = snapshot.val() as Record<string, Omit<ChatMessage, 'id'> | null> | null;
  const updates: Record<string, unknown> = {
    [`conversations/${conversationId}/unreadCount/${currentUid}`]: 0,
  };

  Object.entries(records ?? {}).forEach(([messageId, message]) => {
    if (message?.receiverId === currentUid && !message.seen) {
      updates[`messages/${conversationId}/${messageId}/seen`] = true;
    }
  });

  await update(ref(database), updates);
};

export const subscribeToUserStatus = (
  uid: string,
  onStatus: (isOnline: boolean) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `users/${uid}/status/state`),
    snapshot => onStatus(snapshot.val() === 'online'),
    onError,
  );

export const sendChatMessage = async (input: SendChatMessageInput) => {
  if (input.type === 'text' && !input.text.trim()) {
    throw new Error('Không thể gửi tin nhắn rỗng.');
  }
  if (input.type === 'location' && (
    typeof input.latitude !== 'number' ||
    typeof input.longitude !== 'number' ||
    !Number.isFinite(input.latitude) ||
    !Number.isFinite(input.longitude)
  )) {
    throw new Error('Tọa độ vị trí không hợp lệ.');
  }

  const messageRef = push(ref(database, `messages/${input.conversationId}`));
  const messageId = messageRef.key;
  if (!messageId) {
    throw new Error('Không thể tạo mã tin nhắn.');
  }

  const createdAt = serverTimestamp();
  const message: Record<string, unknown> = {
    id: messageId,
    senderId: input.senderId,
    receiverId: input.receiverId,
    type: input.type,
    text: input.text.trim(),
    createdAt,
    seen: false,
  };

  if (input.type === 'location') {
    message.latitude = input.latitude;
    message.longitude = input.longitude;
  }

  await update(ref(database), {
    [`messages/${input.conversationId}/${messageId}`]: message,
    [`conversations/${input.conversationId}/id`]: input.conversationId,
    [`conversations/${input.conversationId}/members/${input.senderId}`]: true,
    [`conversations/${input.conversationId}/members/${input.receiverId}`]: true,
    [`conversations/${input.conversationId}/lastMessage`]: {
      text: input.text.trim(),
      senderId: input.senderId,
      type: input.type,
      createdAt,
    },
    [`conversations/${input.conversationId}/updatedAt`]: createdAt,
    [`conversations/${input.conversationId}/unreadCount/${input.receiverId}`]: increment(1),
  });
};
