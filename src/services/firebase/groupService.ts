import { push, ref, serverTimestamp, update } from 'firebase/database';
import { database } from './firebaseConfig';
import { createNotificationUpdate } from './notificationService';

export const createGroupConversation = async (
  name: string,
  memberUids: string[],
  creatorUid: string,
) => {
  const normalizedName = name.trim();
  const uniqueMembers = Array.from(new Set([creatorUid, ...memberUids]));
  if (!normalizedName) {
    throw new Error('Vui lòng nhập tên nhóm.');
  }
  if (uniqueMembers.length < 3) {
    throw new Error('Nhóm cần tối thiểu hai thành viên ngoài bạn.');
  }

  const conversationRef = push(ref(database, 'conversations'));
  const conversationId = conversationRef.key;
  if (!conversationId) {
    throw new Error('Không thể tạo mã cuộc trò chuyện.');
  }

  const members = Object.fromEntries(uniqueMembers.map(uid => [uid, true]));
  const unreadCount = Object.fromEntries(uniqueMembers.map(uid => [uid, 0]));
  await update(ref(database), {
    [`conversations/${conversationId}`]: {
      id: conversationId,
      type: 'group',
      name: normalizedName,
      members,
      unreadCount,
      createdBy: creatorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
  });

  const notificationUpdates: Record<string, unknown> = {};
  uniqueMembers.forEach(uid => {
    notificationUpdates[`userChats/${uid}/${conversationId}`] = true;
  });
  uniqueMembers
    .filter(uid => uid !== creatorUid)
    .forEach(uid => Object.assign(
      notificationUpdates,
      createNotificationUpdate(uid, {
        type: 'group_added',
        convId: conversationId,
        fromUid: creatorUid,
        text: `Bạn đã được thêm vào nhóm ${normalizedName}`,
      }),
    ));

  if (Object.keys(notificationUpdates).length > 0) {
    await update(ref(database), notificationUpdates);
  }

  return conversationId;
};
