import { get, push, ref, serverTimestamp, update } from 'firebase/database';
import { database } from './firebaseConfig';
import { createNotificationUpdate } from './notificationService';

interface GroupRecord {
  type?: string;
  name?: string;
  createdBy?: string;
  members?: Record<string, boolean>;
  unreadCount?: Record<string, number>;
}

const getGroupRecord = async (conversationId: string) => {
  const snapshot = await get(ref(database, `conversations/${conversationId}`));
  const group = snapshot.val() as GroupRecord | null;
  if (!group || group.type !== 'group') {
    throw new Error('Không tìm thấy nhóm này.');
  }
  return group;
};

const createSystemMessageUpdates = (
  conversationId: string,
  actorUid: string,
  actorName: string,
  text: string,
) => {
  const messageRef = push(ref(database, `messages/${conversationId}`));
  if (!messageRef.key) {
    throw new Error('Không thể tạo thông báo hệ thống cho nhóm.');
  }
  const timestamp = serverTimestamp();

  return {
    [`messages/${conversationId}/${messageRef.key}`]: {
      id: messageRef.key,
      senderId: actorUid,
      senderName: actorName,
      type: 'system',
      text,
      createdAt: timestamp,
      seen: false,
      recalled: false,
    },
    [`conversations/${conversationId}/lastMessage`]: {
      id: messageRef.key,
      senderId: actorUid,
      senderName: actorName,
      type: 'system',
      text,
      createdAt: timestamp,
    },
    [`conversations/${conversationId}/lastMessageId`]: messageRef.key,
    [`conversations/${conversationId}/updatedAt`]: timestamp,
  };
};

export const renameGroup = async (
  conversationId: string,
  actorUid: string,
  name: string,
) => {
  const group = await getGroupRecord(conversationId);
  if (group.createdBy !== actorUid) {
    throw new Error('Chỉ quản trị viên tạo nhóm mới được đổi tên nhóm.');
  }
  const normalizedName = name.trim();
  if (!normalizedName) {
    throw new Error('Tên nhóm không được để trống.');
  }

  await update(ref(database), {
    [`conversations/${conversationId}/name`]: normalizedName,
    [`conversations/${conversationId}/updatedAt`]: serverTimestamp(),
  });
};

export const addGroupMembers = async (
  conversationId: string,
  actorUid: string,
  actorName: string,
  memberUids: string[],
  groupName: string,
) => {
  const group = await getGroupRecord(conversationId);
  if (group.createdBy !== actorUid) {
    throw new Error('Chỉ quản trị viên tạo nhóm mới được thêm thành viên.');
  }
  const uniqueUids = Array.from(new Set(memberUids))
    .filter(uid => uid !== actorUid && group.members?.[uid] !== true);
  if (uniqueUids.length === 0) {
    throw new Error('Chọn ít nhất một thành viên mới.');
  }

  const updates: Record<string, unknown> = {
    ...createSystemMessageUpdates(
      conversationId,
      actorUid,
      actorName,
      `${actorName} đã thêm ${uniqueUids.length} thành viên vào nhóm ${groupName}.`,
    ),
  };
  uniqueUids.forEach(uid => {
    updates[`conversations/${conversationId}/members/${uid}`] = true;
    updates[`conversations/${conversationId}/unreadCount/${uid}`] = 0;
    updates[`userChats/${uid}/${conversationId}`] = true;
  });

  await update(ref(database), updates);
  const notificationUpdates: Record<string, unknown> = {};
  uniqueUids.forEach(uid => Object.assign(
    notificationUpdates,
    createNotificationUpdate(uid, {
      type: 'group_added',
      convId: conversationId,
      fromUid: actorUid,
      text: `Bạn đã được thêm vào nhóm ${groupName}`,
    }),
  ));
  await update(ref(database), notificationUpdates);
};

export const removeGroupMember = async (
  conversationId: string,
  actorUid: string,
  actorName: string,
  memberUid: string,
) => {
  const group = await getGroupRecord(conversationId);
  if (group.createdBy !== actorUid) {
    throw new Error('Chỉ quản trị viên tạo nhóm mới được xóa thành viên.');
  }
  if (memberUid === actorUid) {
    throw new Error('Quản trị viên hãy dùng chức năng rời nhóm.');
  }
  if (group.members?.[memberUid] !== true) {
    throw new Error('Người dùng này không còn trong nhóm.');
  }

  const memberNameSnapshot = await get(ref(database, `users/${memberUid}/fullName`));
  const memberName = memberNameSnapshot.val() as string | null;
  const updates: Record<string, unknown> = {
    [`conversations/${conversationId}/members/${memberUid}`]: null,
    [`conversations/${conversationId}/unreadCount/${memberUid}`]: null,
    [`userChats/${memberUid}/${conversationId}`]: null,
    [`readStatus/${conversationId}/${memberUid}`]: null,
    [`activeConversations/${conversationId}/${memberUid}`]: null,
    ...createSystemMessageUpdates(
      conversationId,
      actorUid,
      actorName,
      `${actorName} đã xóa ${memberName || 'một thành viên'} khỏi nhóm.`,
    ),
  };
  await update(ref(database), updates);
};

export const leaveGroup = async (
  conversationId: string,
  actorUid: string,
  actorName: string,
) => {
  const group = await getGroupRecord(conversationId);
  if (group.members?.[actorUid] !== true) {
    throw new Error('Bạn không còn là thành viên của nhóm này.');
  }

  const remainingMembers = Object.keys(group.members ?? {})
    .filter(uid => uid !== actorUid && group.members?.[uid] === true);
  const updates: Record<string, unknown> = {
    [`conversations/${conversationId}/members/${actorUid}`]: null,
    [`conversations/${conversationId}/unreadCount/${actorUid}`]: null,
    [`userChats/${actorUid}/${conversationId}`]: null,
    [`readStatus/${conversationId}/${actorUid}`]: null,
    [`typing/${conversationId}/${actorUid}`]: null,
    [`activeConversations/${conversationId}/${actorUid}`]: null,
    ...createSystemMessageUpdates(
      conversationId,
      actorUid,
      actorName,
      `${actorName} đã rời nhóm.`,
    ),
  };
  if (group.createdBy === actorUid && remainingMembers.length > 0) {
    updates[`conversations/${conversationId}/createdBy`] = remainingMembers[0];
  }
  await update(ref(database), updates);
};
