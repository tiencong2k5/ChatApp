import {
  endBefore,
  endAt,
  get,
  increment,
  limitToFirst,
  limitToLast,
  onDisconnect,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  serverTimestamp,
  set,
  startAt,
  update,
} from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import { database } from './firebaseConfig';
import { createNotificationUpdate } from './notificationService';

export type ChatMessageType = 'text' | 'image' | 'location' | 'system';

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName?: string;
  receiverId?: string;
  type: ChatMessageType;
  text: string;
  imageUrl?: string;
  latitude?: number;
  longitude?: number;
  createdAt: number;
  seen?: boolean;
  recalled?: boolean;
  reactions?: Record<string, string>;
  replyTo?: {
    id: string;
    senderId: string;
    senderName: string;
    text: string;
    type: ChatMessageType;
  };
}

export interface ChatConversation {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  members: Record<string, boolean>;
  createdBy?: string;
  unreadCount?: Record<string, number>;
}

export interface UserStatus {
  state: 'online' | 'offline';
  lastChanged: number | null;
}

interface SendChatMessageInput {
  conversationId: string;
  senderId: string;
  senderName: string;
  type: ChatMessageType;
  text: string;
  imageUrl?: string;
  latitude?: number;
  longitude?: number;
  replyTo?: ChatMessage['replyTo'];
}

export const searchChatMessages = async (
  conversationId: string,
  searchText: string,
) => {
  const searchTerm = searchText.trim().toLocaleLowerCase();
  if (!searchTerm) {
    return [];
  }
  const snapshot = await get(ref(database, `messages/${conversationId}`));
  const records = snapshot.val() as Record<string, Omit<ChatMessage, 'id'> | null> | null;
  return mapMessages(records).filter(message =>
    !message.recalled &&
    `${message.text} ${message.replyTo?.text || ''}`.toLocaleLowerCase().includes(searchTerm),
  );
};

export const createMessageReply = (message: ChatMessage) => ({
  id: message.id,
  senderId: message.senderId,
  senderName: message.senderName || 'Thành viên',
  text: message.recalled
    ? 'Tin nhắn đã được thu hồi'
    : message.type === 'image'
      ? '📷 Hình ảnh'
      : message.type === 'location'
        ? '📍 Vị trí'
        : message.text,
  type: message.type,
});

const mapMessages = (
  records: Record<string, Omit<ChatMessage, 'id'> | null> | null,
): ChatMessage[] =>
  Object.entries(records ?? {})
    .flatMap(([id, message]) => message ? [{ ...message, id }] : [])
    .sort((left, right) =>
      left.createdAt - right.createdAt || left.id.localeCompare(right.id),
    );

export const ensureDirectConversation = async (
  conversationId: string,
  firstUid: string,
  secondUid: string,
) => {
  const conversationRef = ref(database, `conversations/${conversationId}`);
  const snapshot = await get(conversationRef);
  if (!snapshot.exists()) {
    try {
      await set(conversationRef, {
        id: conversationId,
        type: 'direct',
        members: { [firstUid]: true, [secondUid]: true },
        createdBy: firstUid,
        unreadCount: { [firstUid]: 0, [secondUid]: 0 },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      const latestSnapshot = await get(conversationRef);
      if (!latestSnapshot.exists()) {
        throw error;
      }
      const latest = latestSnapshot.val() as ChatConversation;
      if (
        latest.type !== 'direct' ||
        latest.members?.[firstUid] !== true ||
        latest.members?.[secondUid] !== true
      ) {
        throw error;
      }
    }
  }

  const existing = (await get(conversationRef)).val() as ChatConversation | null;
  if (existing) {
    if (
      existing.type !== 'direct' ||
      existing.members?.[firstUid] !== true ||
      existing.members?.[secondUid] !== true
    ) {
      throw new Error('Dữ liệu cuộc trò chuyện không hợp lệ hoặc bạn không phải thành viên.');
    }
    if (existing.unreadCount?.[firstUid] === undefined) {
      await set(ref(database, `conversations/${conversationId}/unreadCount/${firstUid}`), 0);
    }
    if (existing.unreadCount?.[secondUid] === undefined) {
      await set(ref(database, `conversations/${conversationId}/unreadCount/${secondUid}`), 0);
    }
  } else {
    throw new Error('Không thể tạo cuộc trò chuyện trong Firebase.');
  }
  await update(ref(database), {
    [`userChats/${firstUid}/${conversationId}`]: true,
    [`userChats/${secondUid}/${conversationId}`]: true,
  });
};

export const subscribeToConversation = (
  conversationId: string,
  onConversation: (conversation: ChatConversation | null) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `conversations/${conversationId}`),
    snapshot => {
      const value = snapshot.val() as Omit<ChatConversation, 'id'> | null;
      onConversation(value ? { ...value, id: conversationId } : null);
    },
    onError,
  );

export const subscribeToChatMessages = (
  conversationId: string,
  onMessages: (messages: ChatMessage[]) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    query(ref(database, `messages/${conversationId}`), orderByChild('createdAt'), limitToLast(20)),
    snapshot => onMessages(mapMessages(
      snapshot.val() as Record<string, Omit<ChatMessage, 'id'> | null> | null,
    )),
    onError,
  );

export const subscribeToChatMessage = (
  conversationId: string,
  messageId: string,
  onMessage: (message: ChatMessage) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `messages/${conversationId}/${messageId}`),
    snapshot => {
      const value = snapshot.val() as Omit<ChatMessage, 'id'> | null;
      if (value) {
        onMessage({ ...value, id: messageId });
      }
    },
    onError,
  );

export const loadChatMessage = async (
  conversationId: string,
  messageId: string,
): Promise<ChatMessage | null> => {
  const snapshot = await get(ref(database, `messages/${conversationId}/${messageId}`));
  const value = snapshot.val() as Omit<ChatMessage, 'id'> | null;
  return value ? { ...value, id: messageId } : null;
};

export const loadOlderChatMessages = async (
  conversationId: string,
  oldestMessage: ChatMessage,
): Promise<ChatMessage[]> => {
  const olderQuery = query(
    ref(database, `messages/${conversationId}`),
    orderByChild('createdAt'),
    endBefore(oldestMessage.createdAt, oldestMessage.id),
    limitToLast(20),
  );
  const snapshot = await get(olderQuery);
  return mapMessages(
    snapshot.val() as Record<string, Omit<ChatMessage, 'id'> | null> | null,
  );
};

export const loadChatMessagesAround = async (
  conversationId: string,
  target: ChatMessage,
): Promise<ChatMessage[]> => {
  const messagesRef = ref(database, `messages/${conversationId}`);
  const [beforeSnapshot, afterSnapshot] = await Promise.all([
    get(query(
      messagesRef,
      orderByChild('createdAt'),
      endAt(target.createdAt, target.id),
      limitToLast(10),
    )),
    get(query(
      messagesRef,
      orderByChild('createdAt'),
      startAt(target.createdAt, target.id),
      limitToFirst(11),
    )),
  ]);
  return mergeMessageLists(
    mapMessages(beforeSnapshot.val() as Record<string, Omit<ChatMessage, 'id'> | null> | null),
    mapMessages(afterSnapshot.val() as Record<string, Omit<ChatMessage, 'id'> | null> | null),
  );
};

const mergeMessageLists = (...lists: ChatMessage[][]) => {
  const messages = new Map<string, ChatMessage>();
  lists.flat().forEach(message => messages.set(message.id, message));
  return [...messages.values()].sort((left, right) =>
    left.createdAt - right.createdAt || left.id.localeCompare(right.id),
  );
};

export const subscribeToTyping = (
  conversationId: string,
  currentUid: string,
  onTyping: (typingUids: string[]) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `typing/${conversationId}`),
    snapshot => {
      const states = snapshot.val() as Record<string, boolean> | null;
      onTyping(Object.entries(states ?? {})
        .filter(([uid, isTyping]) => uid !== currentUid && isTyping)
        .map(([uid]) => uid));
    },
    onError,
  );

const typingWrites = new Map<string, Promise<void>>();

export const registerTypingOnDisconnect = async (
  conversationId: string,
  uid: string,
) => {
  const typingRef = ref(database, `typing/${conversationId}/${uid}`);
  const disconnectOperation = onDisconnect(typingRef);
  await disconnectOperation.remove();
  await remove(typingRef);

  return async () => {
    await setUserTyping(conversationId, uid, false);
    await disconnectOperation.cancel();
    await remove(typingRef);
  };
};

export const setUserTyping = async (
  conversationId: string,
  uid: string,
  isTyping: boolean,
) => {
  const typingRef = ref(database, `typing/${conversationId}/${uid}`);
  const path = `typing/${conversationId}/${uid}`;
  const previousWrite = typingWrites.get(path) || Promise.resolve();
  const nextWrite = previousWrite
    .catch(() => undefined)
    .then(() => isTyping ? set(typingRef, true) : remove(typingRef));
  typingWrites.set(path, nextWrite);

  try {
    await nextWrite;
  } finally {
    if (typingWrites.get(path) === nextWrite) {
      typingWrites.delete(path);
    }
  }
};

export const setActiveConversation = async (
  conversationId: string,
  uid: string,
  active: boolean,
) => {
  const activeRef = ref(database, `activeConversations/${conversationId}/${uid}`);
  if (active) {
    await onDisconnect(activeRef).remove();
    await set(activeRef, { convId: conversationId });
  } else {
    await onDisconnect(activeRef).cancel();
    await remove(activeRef);
  }
};

export const subscribeToReadStatuses = (
  conversationId: string,
  onReadStatuses: (readStatuses: Record<string, number>) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `readStatus/${conversationId}`),
    snapshot => {
      const records = snapshot.val() as Record<string, number | string | null> | null;
      const readStatuses = Object.fromEntries(
        Object.entries(records ?? {}).flatMap(([uid, timestamp]) => {
          const value = typeof timestamp === 'number' ? timestamp : Number(timestamp);
          return Number.isFinite(value) ? [[uid, value]] : [];
        }),
      );
      onReadStatuses(readStatuses);
    },
    onError,
  );

export const markConversationAsRead = async (
  conversationId: string,
  currentUid: string,
) => {
  const notificationSnapshot = await get(ref(database, `notifications/${currentUid}`));
  const notificationRecords = notificationSnapshot.val() as Record<string, { convId?: string; read?: boolean } | null> | null;
  const updates: Record<string, unknown> = {
    [`readStatus/${conversationId}/${currentUid}`]: serverTimestamp(),
    [`conversations/${conversationId}/unreadCount/${currentUid}`]: 0,
  };
  Object.entries(notificationRecords ?? {}).forEach(([notificationId, notification]) => {
    if (notification?.convId === conversationId && !notification.read) {
      updates[`notifications/${currentUid}/${notificationId}/read`] = true;
    }
  });
  await update(ref(database), updates);
};

export const subscribeToUserStatus = (
  uid: string,
  onStatus: (status: UserStatus) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `users/${uid}/status`),
    snapshot => {
      const value = snapshot.val() as Partial<UserStatus> | null;
      onStatus({
        state: value?.state === 'online' ? 'online' : 'offline',
        lastChanged: typeof value?.lastChanged === 'number' ? value.lastChanged : null,
      });
    },
    onError,
  );

export const sendChatMessage = async (input: SendChatMessageInput) => {
  if (input.type === 'text' && !input.text.trim()) {
    throw new Error('Không thể gửi tin nhắn rỗng.');
  }
  if (input.type === 'image' && !input.imageUrl) {
    throw new Error('Ảnh chưa được tải lên.');
  }
  if (input.type === 'location' && (
    typeof input.latitude !== 'number' ||
    typeof input.longitude !== 'number' ||
    !Number.isFinite(input.latitude) ||
    !Number.isFinite(input.longitude)
  )) {
    throw new Error('Tọa độ vị trí không hợp lệ.');
  }

  const conversationSnapshot = await get(ref(database, `conversations/${input.conversationId}`));
  const conversation = conversationSnapshot.val() as ChatConversation | null;
  const memberUids = Object.entries(conversation?.members ?? {})
    .filter(([, isMember]) => isMember)
    .map(([uid]) => uid);
  if (!memberUids.includes(input.senderId)) {
    throw new Error('Bạn không phải thành viên của cuộc trò chuyện này.');
  }

  const messageRef = push(ref(database, `messages/${input.conversationId}`));
  const messageId = messageRef.key;
  if (!messageId) {
    throw new Error('Không thể tạo mã tin nhắn.');
  }

  const recipients = memberUids.filter(uid => uid !== input.senderId);
  const activeStates = await Promise.all(recipients.map(async uid => {
    const snapshot = await get(ref(database, `activeConversations/${input.conversationId}/${uid}`));
    return { uid, isInConversation: Boolean(snapshot.val()) };
  }));
  const createdAt = serverTimestamp();
  const preview = input.type === 'image'
    ? '📷 Hình ảnh'
    : input.type === 'location'
      ? '📍 Vị trí'
      : input.text.trim();
  const message: Record<string, unknown> = {
    id: messageId,
    senderId: input.senderId,
    senderName: input.senderName,
    type: input.type,
    text: input.text.trim(),
    createdAt,
    seen: false,
    recalled: false,
  };
  if (input.replyTo) {
    message.replyTo = input.replyTo;
  }
  if (recipients.length === 1) {
    message.receiverId = recipients[0];
  }
  if (input.type === 'image') {
    message.imageUrl = input.imageUrl;
  }
  if (input.type === 'location') {
    message.latitude = input.latitude;
    message.longitude = input.longitude;
  }

  const updates: Record<string, unknown> = {
    [`messages/${input.conversationId}/${messageId}`]: message,
    [`conversations/${input.conversationId}/lastMessage`]: {
      id: messageId,
      senderId: input.senderId,
      senderName: input.senderName,
      type: input.type,
      text: input.text.trim(),
      createdAt,
    },
    [`conversations/${input.conversationId}/lastMessageId`]: messageId,
    [`conversations/${input.conversationId}/updatedAt`]: createdAt,
  };
  activeStates
    .filter(state => !state.isInConversation)
    .forEach(({ uid }) => Object.assign(
      updates,
      {
        [`conversations/${input.conversationId}/unreadCount/${uid}`]: increment(1),
        ...createNotificationUpdate(uid, {
          type: 'message',
          convId: input.conversationId,
          fromUid: input.senderId,
          text: `${input.senderName}: ${preview}`,
        }),
      },
    ));

  await update(ref(database), updates);
};

export const recallChatMessage = async (
  conversationId: string,
  messageId: string,
  currentUid: string,
) => {
  const [messageSnapshot, conversationSnapshot] = await Promise.all([
    get(ref(database, `messages/${conversationId}/${messageId}`)),
    get(ref(database, `conversations/${conversationId}/lastMessageId`)),
  ]);
  const message = messageSnapshot.val() as ChatMessage | null;
  if (!message || message.senderId !== currentUid) {
    throw new Error('Chỉ người gửi mới có thể thu hồi tin nhắn này.');
  }

  const updates: Record<string, unknown> = {
    [`messages/${conversationId}/${messageId}/recalled`]: true,
  };
  if (conversationSnapshot.val() === messageId) {
    updates[`conversations/${conversationId}/lastMessage/recalled`] = true;
    updates[`conversations/${conversationId}/lastMessage/text`] = 'Tin nhắn đã được thu hồi';
    updates[`conversations/${conversationId}/updatedAt`] = serverTimestamp();
  }
  await update(ref(database), updates);
};

export const setChatMessageReaction = async (
  conversationId: string,
  message: ChatMessage,
  currentUid: string,
  emoji: string,
) => {
  if (message.recalled) {
    return;
  }

  const updates: Record<string, unknown> = {
    [`messages/${conversationId}/${message.id}/reactions/${currentUid}`]: emoji,
  };
  if (message.senderId !== currentUid) {
    Object.assign(
      updates,
      createNotificationUpdate(message.senderId, {
        type: 'reaction',
        convId: conversationId,
        fromUid: currentUid,
        messageId: message.id,
        text: `Đã thả ${emoji} vào tin nhắn của bạn`,
      }),
    );
  }
  await update(ref(database), updates);
};
