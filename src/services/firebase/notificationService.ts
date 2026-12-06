import {
  onValue,
  push,
  ref,
  serverTimestamp,
  update,
} from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import { database } from './firebaseConfig';

export type NotificationType = 'message' | 'group_added' | 'reaction';

export interface ChatNotification {
  id: string;
  type: NotificationType;
  convId: string;
  fromUid: string;
  messageId?: string;
  text: string;
  createdAt: number;
  read: boolean;
}

interface NewNotification {
  type: NotificationType;
  convId: string;
  fromUid: string;
  text: string;
  messageId?: string;
}

export const createNotificationUpdate = (
  uid: string,
  notification: NewNotification,
): Record<string, unknown> => {
  const notificationRef = push(ref(database, `notifications/${uid}`));
  if (!notificationRef.key) {
    throw new Error('Không thể tạo mã thông báo.');
  }

  return {
    [`notifications/${uid}/${notificationRef.key}`]: {
      ...notification,
      createdAt: serverTimestamp(),
      read: false,
    },
  };
};

const mapNotifications = (records: Record<string, Omit<ChatNotification, 'id'> | null> | null) =>
  Object.entries(records ?? {})
    .flatMap(([id, record]) => record ? [{ ...record, id }] : [])
    .sort((left, right) => right.createdAt - left.createdAt);

export const subscribeToNotifications = (
  uid: string,
  onNotifications: (notifications: ChatNotification[]) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `notifications/${uid}`),
    snapshot => onNotifications(
      mapNotifications(snapshot.val() as Record<string, Omit<ChatNotification, 'id'> | null> | null),
    ),
    onError,
  );

export const subscribeToUnreadNotificationCount = (
  uid: string,
  onCount: (count: number) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `notifications/${uid}`),
    snapshot => {
      const records = snapshot.val() as Record<string, { read?: boolean } | null> | null;
      onCount(Object.values(records ?? {}).filter(record => record && !record.read).length);
    },
    onError,
  );

export const markNotificationRead = async (uid: string, notificationId: string) => {
  await update(ref(database, `notifications/${uid}/${notificationId}`), { read: true });
};

export const markAllNotificationsRead = async (uid: string, notifications: ChatNotification[]) => {
  const unread = notifications.filter(notification => !notification.read);
  if (unread.length === 0) {
    return;
  }

  const updates: Record<string, boolean> = {};
  unread.forEach(notification => {
    updates[`${notification.id}/read`] = true;
  });
  await update(ref(database, `notifications/${uid}`), updates);
};
