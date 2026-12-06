const mockRef = jest.fn((_database: unknown, path?: string) => ({ path }));
const mockPush = jest.fn((_reference: unknown) => ({ key: '-message-test' }));
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockGet = jest.fn();
const mockOnValue = jest.fn();
const mockIncrement = jest.fn((amount: number) => ({ increment: amount }));
const mockQuery = jest.fn((...parts: unknown[]) => parts[0]);
const mockOrderByChild = jest.fn((value: string) => ({ orderByChild: value }));
const mockLimitToLast = jest.fn((value: number) => ({ limitToLast: value }));
const mockEndBefore = jest.fn((...values: unknown[]) => ({ endBefore: values }));
const mockOnDisconnect = jest.fn((_reference: unknown) => ({
  cancel: mockDisconnectCancel,
  remove: mockDisconnectRemove,
}));
const mockSet = jest.fn().mockResolvedValue(undefined);
const mockRemove = jest.fn().mockResolvedValue(undefined);
const mockDisconnectCancel = jest.fn().mockResolvedValue(undefined);
const mockDisconnectRemove = jest.fn().mockResolvedValue(undefined);
const mockUnsubscribe = jest.fn();
let mockValueListener: ((snapshot: { val: () => unknown }) => void) | undefined;

jest.mock('firebase/database', () => ({
  increment: (amount: number) => mockIncrement(amount),
  get: (reference: unknown) => mockGet(reference),
  endBefore: (...values: unknown[]) => mockEndBefore(...values),
  limitToLast: (value: number) => mockLimitToLast(value),
  onDisconnect: (reference: unknown) => mockOnDisconnect(reference),
  onValue: (_reference: unknown, listener: (snapshot: { val: () => unknown }) => void) =>
    mockOnValue(_reference, listener),
  orderByChild: (value: string) => mockOrderByChild(value),
  push: (reference: unknown) => mockPush(reference),
  query: (...parts: unknown[]) => mockQuery(...parts),
  ref: (database: unknown, path?: string) => mockRef(database, path),
  remove: (reference: unknown) => mockRemove(reference),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  set: (reference: unknown, value: unknown) => mockSet(reference, value),
  update: (reference: unknown, values: unknown) => mockUpdate(reference, values),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({
  database: {},
}));

import {
  loadOlderChatMessages,
  ensureDirectConversation,
  markConversationAsRead,
  registerTypingOnDisconnect,
  sendChatMessage,
  setUserTyping,
  subscribeToChatMessages,
  subscribeToTyping,
} from '../src/services/firebase/chat';

beforeEach(() => {
  jest.clearAllMocks();
  mockValueListener = undefined;
  mockOnValue.mockImplementation((_reference, listener) => {
    mockValueListener = listener;
    return mockUnsubscribe;
  });
  mockGet.mockImplementation((reference: { path?: string }) => Promise.resolve({
    val: () => reference.path?.startsWith('conversations/')
      ? { members: { uid_A: true, uid_B: true } }
      : false,
  }));
});

test('does not write an empty text message', async () => {
  await expect(sendChatMessage({
    conversationId: 'uid_A_uid_B',
    senderId: 'uid_A',
    senderName: 'Nguyen Van A',
    type: 'text',
    text: '   ',
  })).rejects.toThrow('Không thể gửi tin nhắn rỗng.');

  expect(mockUpdate).not.toHaveBeenCalled();
});

test('does not overwrite the original creator when either member opens a direct chat', async () => {
  const existingConversation = {
    type: 'direct',
    createdBy: 'uid_A',
    members: { uid_A: true, uid_B: true },
    unreadCount: { uid_A: 0, uid_B: 0 },
  };
  mockGet
    .mockResolvedValueOnce({ exists: () => true, val: () => existingConversation })
    .mockResolvedValueOnce({ exists: () => true, val: () => existingConversation });

  await ensureDirectConversation('uid_A_uid_B', 'uid_B', 'uid_A');

  expect(mockSet).not.toHaveBeenCalled();
  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    {
      'userChats/uid_B/uid_A_uid_B': true,
      'userChats/uid_A/uid_A_uid_B': true,
    },
  );
});

test('writes message, last message and unread count together', async () => {
  await sendChatMessage({
    conversationId: 'uid_A_uid_B',
    senderId: 'uid_A',
    senderName: 'Nguyen Van A',
    type: 'text',
    text: 'Xin chào',
  });

  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    expect.objectContaining({
      'messages/uid_A_uid_B/-message-test': expect.objectContaining({
        senderId: 'uid_A',
        receiverId: 'uid_B',
        type: 'text',
        text: 'Xin chào',
        seen: false,
      }),
      'conversations/uid_A_uid_B/lastMessage': expect.objectContaining({
        text: 'Xin chào',
        senderId: 'uid_A',
      }),
      'conversations/uid_A_uid_B/unreadCount/uid_B': { increment: 1 },
      'notifications/uid_B/-message-test': expect.objectContaining({
        type: 'message',
        convId: 'uid_A_uid_B',
        fromUid: 'uid_A',
        read: false,
      }),
    }),
  );
  expect(mockUpdate).toHaveBeenCalledTimes(1);
});

test('increments unread only for group members who are not viewing the conversation', async () => {
  mockGet.mockImplementation((reference: { path?: string }) => Promise.resolve({
    val: () => reference.path === 'conversations/group_1'
      ? { members: { uid_A: true, uid_B: true, uid_C: true } }
      : reference.path === 'activeConversations/group_1/uid_B',
  }));

  await sendChatMessage({
    conversationId: 'group_1',
    senderId: 'uid_A',
    senderName: 'Nguyen Van A',
    type: 'text',
    text: 'Xin chào cả nhóm',
  });

  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    expect.objectContaining({
      'conversations/group_1/unreadCount/uid_C': { increment: 1 },
      'notifications/uid_C/-message-test': expect.objectContaining({ type: 'message' }),
    }),
  );
  const updates = mockUpdate.mock.calls[0][1] as Record<string, unknown>;
  expect(updates).not.toHaveProperty('conversations/group_1/unreadCount/uid_B');
  expect(updates).not.toHaveProperty('notifications/uid_B/-message-test');
});

test('stores the exact coordinates in a location message', async () => {
  await sendChatMessage({
    conversationId: 'uid_A_uid_B',
    senderId: 'uid_A',
    senderName: 'Nguyen Van A',
    type: 'location',
    text: 'Đã gửi vị trí',
    latitude: 10.7769,
    longitude: 106.7009,
  });

  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    expect.objectContaining({
      'messages/uid_A_uid_B/-message-test': expect.objectContaining({
        type: 'location',
        latitude: 10.7769,
        longitude: 106.7009,
      }),
    }),
  );
});

test('streams the latest messages and unsubscribes its listener', () => {
  const onMessages = jest.fn();
  const onError = jest.fn();
  const unsubscribe = subscribeToChatMessages(
    'uid_A_uid_B',
    onMessages,
    onError,
  );

  mockValueListener?.({
    val: () => ({
      '-message-test': {
        senderId: 'uid_A',
        receiverId: 'uid_B',
        type: 'text',
        text: 'Xin chào',
        createdAt: 123,
        seen: false,
      },
    }),
  });

  expect(onMessages).toHaveBeenCalledWith([
    expect.objectContaining({ id: '-message-test', text: 'Xin chào' }),
  ]);
  expect(mockUpdate).not.toHaveBeenCalled();
  expect(mockLimitToLast).toHaveBeenCalledWith(20);

  unsubscribe();
  expect(mockUnsubscribe).toHaveBeenCalled();
});

test('loads exactly the preceding message page before its cursor', async () => {
  mockGet.mockResolvedValue({
    val: () => ({
      '-older': {
        senderId: 'uid_A',
        type: 'text',
        text: 'Tin cũ',
        createdAt: 50,
      },
    }),
  });

  const older = await loadOlderChatMessages('uid_A_uid_B', {
    id: '-newer',
    senderId: 'uid_B',
    type: 'text',
    text: 'Tin mới',
    createdAt: 100,
  });

  expect(older).toEqual([
    expect.objectContaining({ id: '-older', createdAt: 50 }),
  ]);
  expect(mockLimitToLast).toHaveBeenCalledWith(20);
  expect(mockEndBefore).toHaveBeenCalledWith(100, '-newer');
});

test('registers typing cleanup on disconnect and serializes typing changes', async () => {
  const cleanup = await registerTypingOnDisconnect('uid_A_uid_B', 'uid_A');
  await Promise.all([
    setUserTyping('uid_A_uid_B', 'uid_A', true),
    setUserTyping('uid_A_uid_B', 'uid_A', false),
  ]);
  await cleanup();

  expect(mockOnDisconnect).toHaveBeenCalledWith(
    { path: 'typing/uid_A_uid_B/uid_A' },
  );
  expect(mockDisconnectRemove).toHaveBeenCalledTimes(1);
  expect(mockSet).toHaveBeenCalledWith(
    { path: 'typing/uid_A_uid_B/uid_A' },
    true,
  );
  expect(mockRemove).toHaveBeenCalledTimes(4);
  expect(mockDisconnectCancel).toHaveBeenCalledTimes(1);
});

test('emits only other members who are currently typing', () => {
  const onTyping = jest.fn();
  const unsubscribe = subscribeToTyping(
    'uid_A_uid_B',
    'uid_A',
    onTyping,
    jest.fn(),
  );

  mockValueListener?.({
    val: () => ({
      uid_A: true,
      uid_B: true,
      uid_C: false,
    }),
  });

  expect(onTyping).toHaveBeenCalledWith(['uid_B']);
  unsubscribe();
});

test('marks unread messages and conversation count as read from notifications', async () => {
  mockGet.mockImplementation((_reference: { path?: string }) => Promise.resolve({
    val: () => ({
      members: { uid_A: true, uid_B: true },
    }),
  }));

  await markConversationAsRead('uid_A_uid_B', 'uid_B');

  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    {
      'readStatus/uid_A_uid_B/uid_B': 'SERVER_TIMESTAMP',
      'conversations/uid_A_uid_B/unreadCount/uid_B': 0,
    },
  );
});
