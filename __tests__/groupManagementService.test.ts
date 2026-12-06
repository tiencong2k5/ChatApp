const mockRef = jest.fn((_database: unknown, path?: string) => ({ path }));
const mockPush = jest.fn((_reference: unknown) => ({ key: '-system-message' }));
const mockUpdate = jest.fn().mockResolvedValue(undefined);
const mockGet = jest.fn();

jest.mock('firebase/database', () => ({
  get: (reference: unknown) => mockGet(reference),
  push: (reference: unknown) => mockPush(reference),
  ref: (database: unknown, path?: string) => mockRef(database, path),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
  update: (reference: unknown, values: unknown) => mockUpdate(reference, values),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({ database: {} }));

import {
  addGroupMembers,
  leaveGroup,
  renameGroup,
} from '../src/services/firebase/groupManagementService';

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockImplementation((reference: { path?: string }) => Promise.resolve({
    val: () => reference.path === 'users/uid_C/fullName'
      ? 'Le Van C'
      : {
        type: 'group',
        name: 'Nhóm ban đầu',
        createdBy: 'uid_A',
        members: { uid_A: true, uid_B: true },
      },
  }));
});

test('only the group creator can rename it', async () => {
  await expect(renameGroup('group_1', 'uid_B', 'Tên mới'))
    .rejects.toThrow('Chỉ quản trị viên tạo nhóm mới được đổi tên nhóm.');

  expect(mockUpdate).not.toHaveBeenCalled();
});

test('adds members and then writes their notification after membership is committed', async () => {
  await addGroupMembers('group_1', 'uid_A', 'Nguyen Van A', ['uid_C'], 'Nhóm ban đầu');

  expect(mockUpdate).toHaveBeenNthCalledWith(
    1,
    {},
    expect.objectContaining({
      'conversations/group_1/members/uid_C': true,
      'conversations/group_1/unreadCount/uid_C': 0,
      'userChats/uid_C/group_1': true,
    }),
  );
  expect(mockUpdate).toHaveBeenNthCalledWith(
    2,
    {},
    expect.objectContaining({
      'notifications/uid_C/-system-message': expect.objectContaining({
        type: 'group_added',
        convId: 'group_1',
        fromUid: 'uid_A',
      }),
    }),
  );
});

test('leaving a group removes the member index and records a system message', async () => {
  await leaveGroup('group_1', 'uid_B', 'Tran Van B');

  expect(mockUpdate).toHaveBeenCalledWith(
    {},
    expect.objectContaining({
      'conversations/group_1/members/uid_B': null,
      'userChats/uid_B/group_1': null,
      'messages/group_1/-system-message': expect.objectContaining({
        type: 'system',
        text: 'Tran Van B đã rời nhóm.',
      }),
    }),
  );
});
