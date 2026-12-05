import { onValue, ref } from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import { database } from './firebaseConfig';
import type { RealtimeUser } from '../../types/realtimeUser.type';

type UserRecord = Partial<RealtimeUser> | null;

const toRealtimeUser = (uid: string, record: NonNullable<UserRecord>): RealtimeUser => ({
  uid,
  fullName: record.fullName || record.email || 'Người dùng',
  email: record.email || '',
  avatar: record.avatar || '',
  createdAt: record.createdAt || 0,
  status: {
    state: record.status?.state === 'online' ? 'online' : 'offline',
    lastChanged: record.status?.lastChanged ?? null,
  },
});

export const subscribeToUsers = (
  onUsers: (users: RealtimeUser[]) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, 'users'),
    snapshot => {
      const records = snapshot.val() as Record<string, UserRecord> | null;
      const users = Object.entries(records ?? {}).flatMap(([uid, record]) => {
        if (!record) {
          return [];
        }

        return [toRealtimeUser(uid, record)];
      });

      onUsers(users);
    },
    onError,
  );

export const subscribeToUserProfile = (
  uid: string,
  onUser: (user: RealtimeUser | null) => void,
  onError: (error: Error) => void,
): Unsubscribe =>
  onValue(
    ref(database, `users/${uid}`),
    snapshot => {
      const record = snapshot.val() as UserRecord;
      onUser(record ? toRealtimeUser(uid, record) : null);
    },
    onError,
  );
