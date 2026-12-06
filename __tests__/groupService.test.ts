const mockRef = jest.fn((_database: unknown, path: string) => ({ path }));
const mockPush = jest.fn((_reference: unknown) => ({ key: '-group-test' }));
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockServerTimestamp = jest.fn(() => 'SERVER_TIMESTAMP');

jest.mock('firebase/database', () => ({
  push: (reference: unknown) => mockPush(reference),
  ref: (database: unknown, path: string) => mockRef(database, path),
  serverTimestamp: () => mockServerTimestamp(),
  update: (reference: unknown, values: unknown) => mockUpdate(reference, values),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({
  database: {},
}));

jest.mock('../src/services/firebase/notificationService', () => ({
  createNotificationUpdate: (uid: string, notification: unknown) => ({
    [`notifications/${uid}/notification-${uid}`]: notification,
  }),
}));

import { createGroupConversation } from '../src/services/firebase/groupService';

beforeEach(() => {
  jest.clearAllMocks();
});

test('requires a group name and at least two other members', async () => {
  await expect(createGroupConversation('Study group', ['uid_B'], 'uid_A'))
    .rejects.toThrow('Nhóm cần tối thiểu hai thành viên ngoài bạn.');
  expect(mockUpdate).not.toHaveBeenCalled();
});

test('writes group membership and member notifications to Firebase', async () => {
  await expect(createGroupConversation(
    '  Study group  ',
    ['uid_B', 'uid_C', 'uid_B'],
    'uid_A',
  )).resolves.toBe('-group-test');

  expect(mockUpdate).toHaveBeenNthCalledWith(
    1,
    {},
    {
      'conversations/-group-test': expect.objectContaining({
        id: '-group-test',
        type: 'group',
        name: 'Study group',
        members: { uid_A: true, uid_B: true, uid_C: true },
        unreadCount: { uid_A: 0, uid_B: 0, uid_C: 0 },
        createdBy: 'uid_A',
      }),
    },
  );
  expect(mockUpdate).toHaveBeenNthCalledWith(
    2,
    {},
    expect.objectContaining({
      'userChats/uid_A/-group-test': true,
      'userChats/uid_B/-group-test': true,
      'userChats/uid_C/-group-test': true,
      'notifications/uid_B/notification-uid_B': expect.objectContaining({
        type: 'group_added',
        convId: '-group-test',
      }),
      'notifications/uid_C/notification-uid_C': expect.objectContaining({
        type: 'group_added',
        convId: '-group-test',
      }),
    }),
  );
});
