const mockUpdateDatabase = jest.fn().mockResolvedValue(undefined);
const mockUpdateAuthProfile = jest.fn().mockResolvedValue(undefined);
const mockRef = jest.fn((_database: unknown, path: string) => ({ path }));
const mockAuth = { currentUser: { uid: 'uid_A' } };

jest.mock('firebase/auth', () => ({
  updateProfile: (user: unknown, profile: unknown) => mockUpdateAuthProfile(user, profile),
}));

jest.mock('firebase/database', () => ({
  ref: (database: unknown, path: string) => mockRef(database, path),
  update: (reference: unknown, values: unknown) => mockUpdateDatabase(reference, values),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({
  auth: { currentUser: { uid: 'uid_A' } },
  database: {},
}));

import { updateUserProfile } from '../src/services/firebase/userProfile';

beforeEach(() => {
  jest.clearAllMocks();
});

test('updates the Firebase user record and Auth display name', async () => {
  await updateUserProfile('uid_A', '  Nguyen Van A  ', 'https://example.com/avatar.png');

  expect(mockUpdateDatabase).toHaveBeenCalledWith(
    { path: 'users/uid_A' },
    { fullName: 'Nguyen Van A', avatar: 'https://example.com/avatar.png' },
  );
  expect(mockUpdateAuthProfile).toHaveBeenCalledWith(
    mockAuth.currentUser,
    { displayName: 'Nguyen Van A' },
  );
});

test('rejects an empty display name before writing', async () => {
  await expect(updateUserProfile('uid_A', '  ', ''))
    .rejects.toThrow('Tên hiển thị không được để trống.');
  expect(mockUpdateDatabase).not.toHaveBeenCalled();
});
