const mockRef = jest.fn((_database: unknown, path: string) => ({ path }));
const mockUnsubscribeConversations = jest.fn();
const mockUnsubscribeUsers = jest.fn();
let mockConversationListener:
  | ((snapshot: { val: () => unknown }) => void)
  | undefined;
let mockUsersListener:
  | ((users: Array<{
      uid: string;
      fullName: string;
      email: string;
      avatar: string;
      createdAt: number;
      status: { state: 'online' | 'offline'; lastChanged: number | null };
    }>) => void)
  | undefined;

jest.mock('firebase/database', () => ({
  onValue: (
    _reference: unknown,
    listener: (snapshot: { val: () => unknown }) => void,
  ) => {
    mockConversationListener = listener;
    return mockUnsubscribeConversations;
  },
  ref: (database: unknown, path: string) => mockRef(database, path),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({
  database: {},
}));

jest.mock('../src/services/firebase/users', () => ({
  subscribeToUsers: (onUsers: typeof mockUsersListener) => {
    mockUsersListener = onUsers;
    return mockUnsubscribeUsers;
  },
}));

import { subscribeToHomeConversations } from '../src/services/firebase/homeConversations';

beforeEach(() => {
  jest.clearAllMocks();
  mockConversationListener = undefined;
  mockUsersListener = undefined;
});

test('builds a newest-first direct chat list with per-user unread counts', () => {
  const onConversations = jest.fn();
  const onError = jest.fn();
  const unsubscribe = subscribeToHomeConversations('uid_A', onConversations, onError);

  mockConversationListener?.({
    val: () => ({
      uid_A_uid_B: {
        members: { uid_A: true, uid_B: true },
        lastMessage: { text: 'Xin chào', senderId: 'uid_A', createdAt: 100 },
        unreadCount: { uid_A: 0 },
      },
      uid_A_uid_C: {
        members: { uid_A: true, uid_C: true },
        lastMessage: { text: 'Tin mới', senderId: 'uid_C', createdAt: 200 },
        unreadCount: { uid_A: 2 },
      },
      unrelated: {
        members: { uid_B: true, uid_C: true },
        lastMessage: { text: 'Không liên quan', senderId: 'uid_B', createdAt: 300 },
      },
      group_chat: {
        members: { uid_A: true, uid_B: true, uid_C: true },
        lastMessage: { text: 'Nhóm', senderId: 'uid_C', createdAt: 400 },
      },
    }),
  });
  mockUsersListener?.([
    {
      uid: 'uid_B',
      fullName: 'Tran Van B',
      email: 'b@example.com',
      avatar: 'https://example.com/b.png',
      createdAt: 0,
      status: { state: 'offline', lastChanged: null },
    },
    {
      uid: 'uid_C',
      fullName: 'Le Van C',
      email: 'c@example.com',
      avatar: '',
      createdAt: 0,
      status: { state: 'online', lastChanged: null },
    },
  ]);

  expect(onConversations).toHaveBeenLastCalledWith([
    expect.objectContaining({
      id: 'uid_A_uid_C',
      receiverId: 'uid_C',
      name: 'Le Van C',
      lastMessage: 'Tin mới',
      unreadCount: 2,
      updatedAt: 200,
    }),
    expect.objectContaining({
      id: 'uid_A_uid_B',
      receiverId: 'uid_B',
      name: 'Tran Van B',
      avatarUrl: 'https://example.com/b.png',
      lastMessage: 'Xin chào',
      unreadCount: 0,
      updatedAt: 100,
    }),
  ]);

  unsubscribe();
  expect(mockUnsubscribeConversations).toHaveBeenCalled();
  expect(mockUnsubscribeUsers).toHaveBeenCalled();
});
