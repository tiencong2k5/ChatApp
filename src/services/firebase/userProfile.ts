import { updateProfile } from 'firebase/auth';
import { ref, update } from 'firebase/database';
import { auth, database } from './firebaseConfig';

export const updateUserProfile = async (
  uid: string,
  fullName: string,
  avatar: string,
) => {
  const normalizedName = fullName.trim();
  if (!normalizedName) {
    throw new Error('Tên hiển thị không được để trống.');
  }

  await update(ref(database, `users/${uid}`), {
    fullName: normalizedName,
    avatar,
  });
  if (auth.currentUser?.uid === uid) {
    await updateProfile(auth.currentUser, { displayName: normalizedName });
  }
};
