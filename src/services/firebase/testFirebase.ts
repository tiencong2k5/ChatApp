import { onValue, ref } from 'firebase/database';
import { database } from './firebaseConfig';

export const testFirebaseConnection = (timeoutMs = 10_000): Promise<boolean> =>
    new Promise((resolve, reject) => {
        let isSettled = false;
        let unsubscribe: (() => void) | undefined;

        const finish = (connected: boolean, error?: Error) => {
            if (isSettled) {
                return;
            }

            isSettled = true;
            clearTimeout(timeoutId);
            unsubscribe?.();

            if (error) {
                reject(error);
            } else {
                resolve(connected);
            }
        };

        const timeoutId = setTimeout(() => finish(false), timeoutMs);
        unsubscribe = onValue(
            ref(database, '.info/connected'),
            snapshot => {
                if (snapshot.val() === true) {
                    finish(true);
                }
            },
            error => finish(false, error),
        );

        if (isSettled) {
            unsubscribe();
        }
    });
