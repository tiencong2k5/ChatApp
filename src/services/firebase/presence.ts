import {
  onDisconnect,
  onValue,
  ref,
  serverTimestamp,
  set,
} from 'firebase/database';
import type { Unsubscribe } from 'firebase/database';
import { database } from './firebaseConfig';

type PresenceState = 'online' | 'offline';

export const setUserPresence = async (uid: string, state: PresenceState) => {
  await set(ref(database, `users/${uid}/status`), {
    state,
    lastChanged: serverTimestamp(),
  });
};

export const subscribeToOwnPresence = (
  uid: string,
  onError: (error: Error) => void,
): Unsubscribe => {
  const statusRef = ref(database, `users/${uid}/status`);
  let active = true;
  let attempt = 0;
  let writing = false;

  const unsubscribe = onValue(
    ref(database, '.info/connected'),
    snapshot => {
      if (snapshot.val() !== true) {
        attempt += 1;
        writing = false;
        return;
      }

      if (writing) {
        return;
      }

      writing = true;
      const currentAttempt = ++attempt;

      const connect = async () => {
        const operation = onDisconnect(statusRef);
        await operation.set({
          state: 'offline',
          lastChanged: serverTimestamp(),
        });

        if (!active || currentAttempt !== attempt) {
          return;
        }

        await set(statusRef, {
          state: 'online',
          lastChanged: serverTimestamp(),
        });
      };

      connect()
        .catch(onError)
        .finally(() => {
          writing = false;
        });
    },
    onError,
  );

  return () => {
    active = false;
    attempt += 1;
    unsubscribe();
  };
};
