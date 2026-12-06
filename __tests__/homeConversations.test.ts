const listeners = new Map<string, (snapshot: { val: () => unknown }) => void>();
const unsubscribeByPath = new Map<string, jest.Mock>();
const mockRef = jest.fn((_database: unknown, path: string) => ({ path }));
const mockOnValue = jest.fn((
  reference: { path: string },
  listener: (snapshot: { val: () => unknown }) => void,
) => {
  listeners.set(reference.path, listener);
  const unsubscribe = jest.fn();
  unsubscribeByPath.set(reference.path, unsubscribe);
  return unsubscribe;
});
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
const mockUnsubscribeUsers = jest.fn();

jest.mock('firebase/database', () => ({
  onValue: (reference: { path: string }, listener: (snapshot: { val: () => unknown }) => void) =>
    mockOnValue(reference, listener),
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
  listeners.clear();
  unsubscribeByPath.clear();
  mockUsersListener = undefined;
});

test('builds a newest-first direct and group chat list with per-user unread counts', () => {
  const onConversations = jest.fn();
  const onError = jest.fn();
  const unsubscribe = subscribeToHomeConversations('uid_A', onConversations, onError);

  listeners.get('userChats/uid_A')?.({
    val: () => ({
      uid_A_uid_B: true,
      uid_A_uid_C: true,
      group_chat: true,
    }),
  });
  listeners.get('conversations/uid_A_uid_B')?.({
    val: () => ({
      members: { uid_A: true, uid_B: true },
      lastMessage: { text: 'Xin chào', senderId: 'uid_A', createdAt: 100 },
      unreadCount: { uid_A: 0 },
    }),
  });
  listeners.get('conversations/uid_A_uid_C')?.({
    val: () => ({
      members: { uid_A: true, uid_C: true },
      lastMessage: { text: 'Tin mới', senderId: 'uid_C', createdAt: 200 },
      unreadCount: { uid_A: 2 },
    }),
  });
  listeners.get('conversations/group_chat')?.({
    val: () => ({
      type: 'group',
      name: 'Nhóm học tập',
      members: { uid_A: true, uid_B: true, uid_C: true },
      lastMessage: { text: 'Nhóm', senderId: 'uid_C', createdAt: 400 },
      unreadCount: { uid_A: 3 },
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
      id: 'group_chat',
      type: 'group',
      receiverId: null,
      memberIds: ['uid_A', 'uid_B', 'uid_C'],
      name: 'Nhóm học tập',
      lastMessage: 'Nhóm',
      unreadCount: 3,
      updatedAt: 400,
    }),
    expect.objectContaining({
      id: 'uid_A_uid_C',
      type: 'direct',
      receiverId: 'uid_C',
      name: 'Le Van C',
      lastMessage: 'Tin mới',
      unreadCount: 2,
      updatedAt: 200,
    }),
    expect.objectContaining({
      id: 'uid_A_uid_B',
      type: 'direct',
      receiverId: 'uid_B',
      name: 'Tran Van B',
      avatarUrl: 'https://example.com/b.png',
      lastMessage: 'Xin chào',
      unreadCount: 0,
      updatedAt: 100,
    }),
  ]);

  unsubscribe();
  expect(unsubscribeByPath.get('userChats/uid_A')).toHaveBeenCalled();
  expect(unsubscribeByPath.get('conversations/group_chat')).toHaveBeenCalled();
  expect(mockUnsubscribeUsers).toHaveBeenCalled();
});
