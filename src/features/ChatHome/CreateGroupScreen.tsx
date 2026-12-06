import Ionicons from '@react-native-vector-icons/ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../Context/AuthContext';
import { createGroupConversation } from '../../services/firebase/groupService';
import { subscribeToUsers } from '../../services/firebase/users';
import type { RealtimeUser } from '../../types/realtimeUser.type';
import type { ChatStackParamList } from '../../navigation/navigation.types';

type Props = NativeStackScreenProps<ChatStackParamList, 'CreateGroup'>;

const getInitials = (name: string) =>
  name.trim().split(/\s+/).slice(-2).map(part => part.charAt(0)).join('').toUpperCase();

function CreateGroupScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [users, setUsers] = useState<RealtimeUser[]>([]);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToUsers(
      nextUsers => {
        setUsers(nextUsers);
        setIsLoadingUsers(false);
        setErrorMessage(null);
      },
      error => {
        setErrorMessage(error.message);
        setIsLoadingUsers(false);
      },
    );
    return unsubscribe;
  }, []);

  const contacts = useMemo(
    () => users.filter(contact => contact.uid !== user?.uid)
      .sort((left, right) => left.fullName.localeCompare(right.fullName, 'vi')),
    [user?.uid, users],
  );

  const toggleMember = (uid: string) => {
    setSelectedUids(current =>
      current.includes(uid) ? current.filter(value => value !== uid) : [...current, uid],
    );
  };

  const createGroup = async () => {
    if (!user?.uid || isCreating) {
      return;
    }
    if (name.trim().length === 0) {
      Alert.alert('Thiếu tên nhóm', 'Vui lòng nhập tên nhóm.');
      return;
    }
    if (selectedUids.length < 2) {
      Alert.alert('Chưa đủ thành viên', 'Hãy chọn tối thiểu hai người ngoài bạn.');
      return;
    }

    setIsCreating(true);
    try {
      const conversationId = await createGroupConversation(name, selectedUids, user.uid);
      navigation.replace('ChatDetailScreen', {
        conversationId,
        receiverId: null,
        userName: name.trim(),
        avatar: null,
        memberIds: [user.uid, ...selectedUids],
      });
    } catch (error) {
      Alert.alert(
        'Không tạo được nhóm',
        error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.',
      );
    } finally {
      setIsCreating(false);
    }
  };

  const renderContact = ({ item }: { item: RealtimeUser }) => {
    const selected = selectedUids.includes(item.uid);
    return (
      <TouchableOpacity
        style={styles.contactRow}
        onPress={() => toggleMember(item.uid)}
        activeOpacity={0.7}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: selected }}
      >
        {item.avatar
          ? <Image source={{ uri: item.avatar }} style={styles.avatar} />
          : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarInitials}>{getInitials(item.fullName)}</Text>
            </View>
          )
        }
        <View style={styles.contactInfo}>
          <Text style={styles.contactName} numberOfLines={1}>{item.fullName}</Text>
          <Text style={styles.contactEmail} numberOfLines={1}>{item.email}</Text>
        </View>
        <Ionicons
          name={selected ? 'checkbox' : 'square-outline'}
          size={23}
          color={selected ? '#0084FF' : '#94A3B8'}
        />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={25} color="#0084FF" />
        </TouchableOpacity>
        <Text style={styles.title}>Tạo nhóm</Text>
        <View style={styles.backButton} />
      </View>

      <View style={styles.form}>
        <Text style={styles.label}>Tên nhóm</Text>
        <TextInput
          style={styles.nameInput}
          placeholder="Ví dụ: Nhóm học tập"
          placeholderTextColor="#94A3B8"
          value={name}
          onChangeText={setName}
          maxLength={60}
          returnKeyType="done"
        />
        <Text style={styles.label}>Chọn thành viên (ít nhất 2 người)</Text>
        <Text style={styles.selectionText}>Đã chọn: {selectedUids.length}</Text>
      </View>

      {isLoadingUsers ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0084FF" />
        </View>
      ) : errorMessage ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={item => item.uid}
          renderItem={renderContact}
          ItemSeparatorComponent={ContactSeparator}
          ListEmptyComponent={(
            <Text style={styles.emptyText}>Chưa có người dùng khác trong danh bạ.</Text>
          )}
          contentContainerStyle={contacts.length === 0 && styles.emptyList}
        />
      )}

      <TouchableOpacity
        style={[
          styles.createButton,
          (isCreating || selectedUids.length < 2 || !name.trim()) && styles.disabledButton,
        ]}
        onPress={createGroup}
        disabled={isCreating || selectedUids.length < 2 || !name.trim()}
        accessibilityRole="button"
      >
        {isCreating
          ? <ActivityIndicator color="#FFFFFF" />
          : <Text style={styles.createButtonText}>Tạo nhóm</Text>
        }
      </TouchableOpacity>
    </SafeAreaView>
  );
}

function ContactSeparator() {
  return <View style={styles.separator} />;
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
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  backButton: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    color: '#0F172A',
    fontSize: 19,
    fontWeight: '700',
    textAlign: 'center',
  },
  form: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  label: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  nameInput: {
    height: 46,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: '#0F172A',
    marginBottom: 18,
  },
  selectionText: {
    color: '#64748B',
    fontSize: 12,
    marginBottom: 4,
  },
  contactRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E2E8F0',
    marginRight: 12,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0E7FF',
  },
  avatarInitials: {
    color: '#4338CA',
    fontWeight: '700',
  },
  contactInfo: {
    flex: 1,
  },
  contactName: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '600',
  },
  contactEmail: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 3,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
    marginLeft: 74,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyList: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  emptyText: {
    color: '#64748B',
    textAlign: 'center',
  },
  errorText: {
    color: '#B91C1C',
    textAlign: 'center',
  },
  createButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    margin: 16,
    borderRadius: 12,
    backgroundColor: '#0084FF',
  },
  disabledButton: {
    opacity: 0.5,
  },
  createButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});

export default CreateGroupScreen;
