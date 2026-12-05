const mockRef = jest.fn((_database: unknown, path?: string) => ({ path }));
const mockPush = jest.fn((_reference: unknown) => ({ key: '-message-test' }));
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockGet = jest.fn();
const mockOnValue = jest.fn();
const mockIncrement = jest.fn((amount: number) => ({ increment: amount }));
const mockUnsubscribe = jest.fn();
let mockValueListener: ((snapshot: { val: () => unknown }) => void) | undefined;

jest.mock('firebase/database', () => ({
  increment: (amount: number) => mockIncrement(amount),
  get: (reference: unknown) => mockGet(reference),
  onValue: (_reference: unknown, listener: (snapshot: { val: () => unknown }) => void) =>
    mockOnValue(_reference, listener),
  push: (reference: unknown) => mockPush(reference),
  ref: (database: unknown, path?: string) => mockRef(database, path),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  update: (reference: unknown, values: unknown) => mockUpdate(reference, values),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({
  database: {},
}));

import {
  markConversationAsRead,
  sendChatMessage,
  subscribeToChatMessages,
} from '../src/services/firebase/chat';

beforeEach(() => {
  jest.clearAllMocks();
  mockValueListener = undefined;
  mockOnValue.mockImplementation((_reference, listener) => {
    mockValueListener = listener;
    return mockUnsubscribe;
  });
});

test('does not write an empty text message', async () => {
  await expect(sendChatMessage({
    conversationId: 'uid_A_uid_B',
    senderId: 'uid_A',
    receiverId: 'uid_B',
    type: 'text',
    text: '   ',
  })).rejects.toThrow('Không thể gửi tin nhắn rỗng.');

  expect(mockUpdate).not.toHaveBeenCalled();
});

test('writes message, last message and unread count together', async () => {
  await sendChatMessage({
    conversationId: 'uid_A_uid_B',
    senderId: 'uid_A',
    receiverId: 'uid_B',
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
    }),
  );
});

test('stores the exact coordinates in a location message', async () => {
  await sendChatMessage({
    conversationId: 'uid_A_uid_B',
    senderId: 'uid_A',
    receiverId: 'uid_B',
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

test('marks unseen incoming messages read and unsubscribes its listener', () => {
  const onMessages = jest.fn();
  const onError = jest.fn();
  const unsubscribe = subscribeToChatMessages(
    'uid_A_uid_B',
    'uid_B',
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
  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    expect.objectContaining({
      'messages/uid_A_uid_B/-message-test/seen': true,
      'conversations/uid_A_uid_B/unreadCount/uid_B': 0,
    }),
  );

  unsubscribe();
  expect(mockUnsubscribe).toHaveBeenCalled();
});

test('marks unread messages and conversation count as read from notifications', async () => {
  mockGet.mockResolvedValue({
    val: () => ({
      '-incoming': {
        senderId: 'uid_A',
        receiverId: 'uid_B',
        seen: false,
      },
      '-already-read': {
        senderId: 'uid_A',
        receiverId: 'uid_B',
        seen: true,
      },
      '-outgoing': {
        senderId: 'uid_B',
        receiverId: 'uid_A',
        seen: false,
      },
    }),
  });

  await markConversationAsRead('uid_A_uid_B', 'uid_B');

  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    {
      'conversations/uid_A_uid_B/unreadCount/uid_B': 0,
      'messages/uid_A_uid_B/-incoming/seen': true,
    },
  );
});
