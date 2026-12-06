const mockOnValue = jest.fn();
const mockRef = jest.fn((_database: unknown, path: string) => ({ path }));
const mockUnsubscribe = jest.fn();
let mockListener:
  | ((snapshot: { val: () => unknown }) => void)
  | undefined;

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    createChannel: jest.fn().mockResolvedValue('chat-messages'),
    displayNotification: jest.fn().mockResolvedValue(undefined),
    requestPermission: jest.fn().mockResolvedValue(undefined),
  },
  AndroidImportance: { HIGH: 4 },
}));

jest.mock('react-native', () => ({
  AppState: { currentState: 'background' },
}));

jest.mock('firebase/database', () => ({
  onValue: (
    reference: unknown,
    listener: (snapshot: { val: () => unknown }) => void,
  ) => {
    mockOnValue(reference, listener);
    mockListener = listener;
    return mockUnsubscribe;
  },
  ref: (database: unknown, path: string) => mockRef(database, path),
}));

jest.mock('../src/services/firebase/firebaseConfig', () => ({ database: {} }));

import {
  prepareLocalNotifications,
  subscribeToBackgroundLocalNotifications,
} from '../src/services/firebase/localNotifications';

const mockNotifee = require('@notifee/react-native').default as {
  createChannel: jest.Mock;
  displayNotification: jest.Mock;
  requestPermission: jest.Mock;
};
const mockAppState = require('react-native').AppState as { currentState: string };

beforeEach(() => {
  jest.clearAllMocks();
  mockListener = undefined;
  mockAppState.currentState = 'background';
});

test('prepares permission and the Android channel', async () => {
  await prepareLocalNotifications();

  expect(mockNotifee.requestPermission).toHaveBeenCalled();
  expect(mockNotifee.createChannel).toHaveBeenCalledWith({
    id: 'chat-messages',
    name: 'Tin nhắn',
    importance: 4,
  });
});

test('ignores existing notifications and displays each new background notification once', async () => {
  const unsubscribe = subscribeToBackgroundLocalNotifications('uid_A', jest.fn());
  mockListener?.({
    val: () => ({ existing: { text: 'Đã có từ trước', read: false } }),
  });
  mockListener?.({
    val: () => ({
      existing: { text: 'Đã có từ trước', read: false },
      latest: { text: 'Tin mới', read: false, fromUid: 'uid_B' },
    }),
  });
  mockListener?.({
    val: () => ({
      existing: { text: 'Đã có từ trước', read: false },
      latest: { text: 'Tin mới', read: false, fromUid: 'uid_B' },
    }),
  });
  await new Promise<void>(resolve => setTimeout(resolve, 0));

  expect(mockNotifee.displayNotification).toHaveBeenCalledTimes(1);
  expect(mockNotifee.displayNotification).toHaveBeenCalledWith(
    expect.objectContaining({ body: 'Tin mới' }),
  );
  unsubscribe();
  expect(mockUnsubscribe).toHaveBeenCalled();
});

test('does not display a local notification while the app is active', async () => {
  mockAppState.currentState = 'active';
  subscribeToBackgroundLocalNotifications('uid_A', jest.fn());
  mockListener?.({ val: () => null });
  mockListener?.({
    val: () => ({ latest: { text: 'Tin mới', read: false } }),
  });
  await new Promise<void>(resolve => setTimeout(resolve, 0));

  expect(mockNotifee.displayNotification).not.toHaveBeenCalled();
});
