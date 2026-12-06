import notifee, { AndroidImportance } from '@notifee/react-native';
import { AppState } from 'react-native';
import { onValue, ref } from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import { database } from './firebaseConfig';

interface NotificationRecord {
  type?: string;
  fromUid?: string;
  text?: string;
  read?: boolean;
}

export const subscribeToBackgroundLocalNotifications = (
  uid: string,
  onError: (error: Error) => void,
): Unsubscribe => {
  let initialSnapshotReceived = false;
  const knownIds = new Set<string>();

  const unsubscribe = onValue(
    ref(database, `notifications/${uid}`),
    snapshot => {
      const records = snapshot.val() as Record<string, NotificationRecord | null> | null;
      const entries = Object.entries(records ?? {});
      if (!initialSnapshotReceived) {
        entries.forEach(([id]) => knownIds.add(id));
        initialSnapshotReceived = true;
        return;
      }

      entries.forEach(([id, notification]) => {
        if (knownIds.has(id)) {
          return;
        }
        knownIds.add(id);
        if (!notification || notification.read || AppState.currentState === 'active') {
          return;
        }

        displayLocalNotification(notification).catch(onError);
      });
    },
    onError,
  );

  return unsubscribe;
};

export const prepareLocalNotifications = async () => {
  await notifee.requestPermission();
  await notifee.createChannel({
    id: 'chat-messages',
    name: 'Tin nhắn',
    importance: AndroidImportance.HIGH,
  });
};

const displayLocalNotification = async (notification: NotificationRecord) => {
  const channelId = await notifee.createChannel({
    id: 'chat-messages',
    name: 'Tin nhắn',
    importance: AndroidImportance.HIGH,
  });
  await notifee.displayNotification({
    title: notification.type === 'group_added' ? 'Bạn được thêm vào nhóm' : 'Tin nhắn mới',
    body: notification.text || 'Bạn có hoạt động mới.',
    data: { fromUid: notification.fromUid || '' },
    android: {
      channelId,
      pressAction: { id: 'default' },
    },
  });
};
