const mockRef = jest.fn((_database: unknown, path: string) => ({ path }));
const mockOnValue = jest.fn();
const mockPush = jest.fn((_reference: unknown) => ({ key: '-notification-test' }));
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockServerTimestamp = jest.fn(() => 'SERVER_TIMESTAMP');
const mockUnsubscribe = jest.fn();
let mockListener: ((snapshot: { val: () => unknown }) => void) | undefined;

jest.mock('firebase/database', () => ({
  onValue: (reference: unknown, listener: (snapshot: { val: () => unknown }) => void) =>
    mockOnValue(reference, listener),
  push: (reference: unknown) => mockPush(reference),
  ref: (database: unknown, path: string) => mockRef(database, path),
  serverTimestamp: () => mockServerTimestamp(),
  update: (reference: unknown, values: unknown) => mockUpdate(reference, values),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({
  database: {},
}));

import {
  createNotificationUpdate,
  markAllNotificationsRead,
  subscribeToUnreadNotificationCount,
} from '../src/services/firebase/notificationService';

beforeEach(() => {
  jest.clearAllMocks();
  mockListener = undefined;
  mockOnValue.mockImplementation((_reference, listener) => {
    mockListener = listener;
    return mockUnsubscribe;
  });
});

test('creates a Firebase notification record using a server timestamp', () => {
  expect(createNotificationUpdate('uid_B', {
    type: 'message',
    convId: 'uid_A_uid_B',
    fromUid: 'uid_A',
    text: 'Xin chào',
  })).toEqual({
    'notifications/uid_B/-notification-test': {
      type: 'message',
      convId: 'uid_A_uid_B',
      fromUid: 'uid_A',
      text: 'Xin chào',
      createdAt: 'SERVER_TIMESTAMP',
      read: false,
    },
  });
});

test('subscribes to unread notification count and cleans up', () => {
  const onCount = jest.fn();
  const unsubscribe = subscribeToUnreadNotificationCount('uid_B', onCount, jest.fn());

  mockListener?.({
    val: () => ({
      one: { read: false },
      two: { read: true },
      three: { read: false },
    }),
  });

  expect(onCount).toHaveBeenCalledWith(2);
  unsubscribe();
  expect(mockUnsubscribe).toHaveBeenCalled();
});

test('marks only unread notification records as read', async () => {
  await markAllNotificationsRead('uid_B', [
    {
      id: 'one',
      type: 'message',
      convId: 'conv-1',
      fromUid: 'uid_A',
      text: 'A',
      createdAt: 1,
      read: false,
    },
    {
      id: 'two',
      type: 'reaction',
      convId: 'conv-2',
      fromUid: 'uid_C',
      text: 'B',
      createdAt: 2,
      read: true,
    },
  ]);

  expect(mockUpdate).toHaveBeenCalledWith(
    { path: 'notifications/uid_B' },
    { 'one/read': true },
  );
});
