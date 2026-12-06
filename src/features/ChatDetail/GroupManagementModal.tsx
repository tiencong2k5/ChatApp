import Ionicons from '@react-native-vector-icons/ionicons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  addGroupMembers,
  leaveGroup,
  removeGroupMember,
  renameGroup,
} from '../../services/firebase/groupManagementService';
import { subscribeToUsers } from '../../services/firebase/users';
import type { RealtimeUser } from '../../types/realtimeUser.type';

interface Props {
  visible: boolean;
  conversationId: string;
  groupName: string;
  createdBy?: string;
  currentUid: string;
  currentName: string;
  memberIds: string[];
  onClose: () => void;
  onLeave: () => void;
}

function GroupManagementModal({
  visible,
  conversationId,
  groupName,
  createdBy,
  currentUid,
  currentName,
  memberIds,
  onClose,
  onLeave,
}: Props) {
  const [users, setUsers] = useState<RealtimeUser[]>([]);
  const [nameInput, setNameInput] = useState(groupName);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [isWorking, setIsWorking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isAdmin = currentUid === createdBy;
  const memberSet = useMemo(() => new Set(memberIds), [memberIds]);
  const usersById = useMemo(() => new Map(users.map(user => [user.uid, user])), [users]);
  const availableUsers = users.filter(user =>
    user.uid !== currentUid && !memberSet.has(user.uid),
  );

  useEffect(() => {
    if (!visible) {
      return;
    }
    setNameInput(groupName);
    setSelectedUids([]);
    return subscribeToUsers(
      setUsers,
      error => setErrorMessage(error.message),
    );
  }, [groupName, visible]);

  const perform = async (action: () => Promise<void>, successMessage: string): Promise<boolean> => {
    if (isWorking) {
      return false;
    }
    setIsWorking(true);
    try {
      await action();
      Alert.alert('Hoàn tất', successMessage);
      return true;
    } catch (error) {
      Alert.alert(
        'Không thể cập nhật nhóm',
        error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.',
      );
      return false;
    } finally {
      setIsWorking(false);
    }
  };

  const toggleMember = (uid: string) => {
    setSelectedUids(current =>
      current.includes(uid) ? current.filter(value => value !== uid) : [...current, uid],
    );
  };

  const confirmRemove = (uid: string) => {
    const fullName = usersById.get(uid)?.fullName || 'thành viên này';
    Alert.alert('Xóa thành viên?', `Xóa ${fullName} khỏi nhóm?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: () => {
          perform(
            () => removeGroupMember(conversationId, currentUid, currentName, uid),
            `Đã xóa ${fullName} khỏi nhóm.`,
          ).catch(error => setErrorMessage(String(error)));
        },
      },
    ]);
  };

  const confirmLeave = () => {
    Alert.alert('Rời nhóm?', 'Bạn sẽ không còn nhận được tin nhắn trong nhóm này.', [
      { text: 'Ở lại', style: 'cancel' },
      {
        text: 'Rời nhóm',
        style: 'destructive',
        onPress: () => {
          perform(
            () => leaveGroup(conversationId, currentUid, currentName),
            'Bạn đã rời nhóm.',
          ).then(success => {
            if (success) {
              onLeave();
            }
          });
        },
      },
    ]);
  };

  const renderUser = ({ item, existing }: { item: RealtimeUser; existing: boolean }) => {
    const selected = selectedUids.includes(item.uid);
    return (
      <TouchableOpacity
        style={styles.userRow}
        onPress={() => existing ? undefined : toggleMember(item.uid)}
        disabled={existing || !isAdmin}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: existing || selected, disabled: existing || !isAdmin }}
      >
        {item.avatar
          ? <Image source={{ uri: item.avatar }} style={styles.avatar} />
          : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.initial}>{item.fullName.charAt(0).toUpperCase()}</Text>
            </View>
          )
        }
        <Text style={styles.userName} numberOfLines={1}>{item.fullName}</Text>
        {existing && isAdmin && item.uid !== currentUid ? (
          <TouchableOpacity
            style={styles.removeButton}
            onPress={() => confirmRemove(item.uid)}
            accessibilityRole="button"
            accessibilityLabel={`Xóa ${item.fullName} khỏi nhóm`}
          >
            <Ionicons name="close-circle" size={23} color="#DC2626" />
          </TouchableOpacity>
        ) : (
          <Ionicons
            name={existing || selected ? 'checkbox' : 'square-outline'}
            size={22}
            color={existing || selected ? '#0084FF' : '#94A3B8'}
          />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} accessibilityRole="button">
            <Ionicons name="close" size={26} color="#0F172A" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Quản lý nhóm</Text>
          <View style={styles.headerAction}>
            {isWorking && <ActivityIndicator size="small" color="#0084FF" />}
          </View>
        </View>
        <FlatList
          data={memberIds.map(uid => usersById.get(uid)).filter((user): user is RealtimeUser => Boolean(user))}
          keyExtractor={item => item.uid}
          renderItem={({ item }) => renderUser({ item, existing: true })}
          ListHeaderComponent={(
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Tên nhóm</Text>
              <View style={styles.renameRow}>
                <TextInput
                  style={styles.nameInput}
                  value={nameInput}
                  onChangeText={setNameInput}
                  editable={isAdmin && !isWorking}
                  maxLength={60}
                />
                {isAdmin && (
                  <TouchableOpacity
                    style={styles.smallButton}
                    disabled={isWorking || !nameInput.trim() || nameInput.trim() === groupName}
                    onPress={() => {
                      perform(
                        () => renameGroup(conversationId, currentUid, nameInput),
                        'Đã đổi tên nhóm.',
                      ).catch(error => setErrorMessage(String(error)));
                    }}
                  >
                    <Text style={styles.smallButtonText}>Lưu</Text>
                  </TouchableOpacity>
                )}
              </View>
              <Text style={styles.sectionTitle}>Thành viên ({memberIds.length})</Text>
            </View>
          )}
          ListFooterComponent={(
            <View style={styles.section}>
              {isAdmin && (
                <>
                  <Text style={styles.sectionTitle}>Thêm thành viên</Text>
                  {availableUsers.map(user => (
                    <View key={user.uid}>
                      {renderUser({ item: user, existing: false })}
                    </View>
                  ))}
                  {availableUsers.length === 0 && (
                    <Text style={styles.helperText}>Không còn liên hệ để thêm.</Text>
                  )}
                  {selectedUids.length > 0 && (
                    <TouchableOpacity
                      style={styles.primaryButton}
                      disabled={isWorking}
                      onPress={() => {
                        perform(
                          () => addGroupMembers(
                            conversationId,
                            currentUid,
                            currentName,
                            selectedUids,
                            groupName,
                          ),
                          'Đã thêm thành viên vào nhóm.',
                        ).then(success => {
                          if (success) {
                            setSelectedUids([]);
                          }
                        });
                      }}
                    >
                      <Text style={styles.primaryButtonText}>
                        Thêm {selectedUids.length} thành viên
                      </Text>
                    </TouchableOpacity>
                  )}
                </>
              )}
              {!!errorMessage && <Text style={styles.errorText}>{errorMessage}</Text>}
              <TouchableOpacity style={styles.leaveButton} onPress={confirmLeave} disabled={isWorking}>
                <Text style={styles.leaveButtonText}>Rời nhóm</Text>
              </TouchableOpacity>
            </View>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '700',
  },
  headerAction: {
    width: 26,
  },
  section: {
    padding: 16,
  },
  sectionTitle: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
    marginTop: 8,
  },
  renameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  nameInput: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 9,
    color: '#0F172A',
  },
  smallButton: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginLeft: 8,
    borderRadius: 9,
    backgroundColor: '#E8F3FF',
  },
  smallButtonText: {
    color: '#0084FF',
    fontWeight: '700',
  },
  userRow: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 10,
    backgroundColor: '#E2E8F0',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0E7FF',
  },
  initial: {
    color: '#4338CA',
    fontWeight: '700',
  },
  userName: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
  },
  removeButton: {
    padding: 4,
  },
  helperText: {
    color: '#64748B',
    fontSize: 13,
  },
  primaryButton: {
    alignItems: 'center',
    paddingVertical: 13,
    marginTop: 10,
    borderRadius: 10,
    backgroundColor: '#0084FF',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  leaveButton: {
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
  },
  leaveButtonText: {
    color: '#DC2626',
    fontWeight: '700',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
  },
});

export default GroupManagementModal;
