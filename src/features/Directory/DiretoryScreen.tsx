import Ionicons from '@react-native-vector-icons/ionicons';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../Context/AuthContext';
import { subscribeToUsers } from '../../services/firebase/users';
import type { RealtimeUser } from '../../types/realtimeUser.type';
import type { MainTabsParamList } from '../../navigation/navigation.types';

type Props = BottomTabScreenProps<MainTabsParamList, 'People'>;

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map(part => part.charAt(0))
    .join('')
    .toUpperCase();
}

function DirectoryScreen({ navigation }: Props) {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<RealtimeUser[]>([]);
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeToUsers(
      nextUsers => {
        setUsers(nextUsers);
        setErrorMessage(null);
        setIsLoading(false);
      },
      error => {
        setErrorMessage(error.message);
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, []);

  const contacts = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    return users
      .filter(contact => contact.uid !== currentUser?.uid)
      .filter(contact =>
        !query ||
        contact.fullName.toLocaleLowerCase().includes(query) ||
        contact.email.toLocaleLowerCase().includes(query),
      )
      .sort((left, right) => left.fullName.localeCompare(right.fullName, 'vi'));
  }, [currentUser?.uid, searchText, users]);

  const openChat = (contact: RealtimeUser) => {
    if (!currentUser) {
      return;
    }

    const conversationId = [currentUser.uid, contact.uid].sort().join('_');
    navigation.navigate('Chats', {
      screen: 'ChatDetailScreen',
      params: {
        conversationId,
        receiverId: contact.uid,
        userName: contact.fullName,
        avatar: contact.avatar || null,
        memberIds: [currentUser.uid, contact.uid],
      },
    });
  };

  const renderContact = ({ item }: { item: RealtimeUser }) => {
    const isOnline = item.status.state === 'online';

    return (
      <TouchableOpacity
        style={styles.contactItem}
        onPress={() => openChat(item)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Mở cuộc trò chuyện với ${item.fullName}`}
      >
        <View style={styles.avatarContainer}>
          {item.avatar
            ? <Image source={{ uri: item.avatar }} style={styles.avatar} />
            : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitials}>{getInitials(item.fullName)}</Text>
              </View>
            )
          }
          <View style={[styles.statusDot, isOnline ? styles.onlineDot : styles.offlineDot]} />
        </View>
        <View style={styles.infoContainer}>
          <Text style={styles.userName} numberOfLines={1}>{item.fullName}</Text>
          <Text style={[styles.statusText, isOnline ? styles.onlineText : styles.offlineText]}>
            {isOnline ? 'Đang hoạt động' : 'Ngoại tuyến'}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Danh bạ</Text>
        <Text style={styles.contactCount}>{contacts.length}</Text>
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={19} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm theo tên hoặc email"
          placeholderTextColor="#94A3B8"
          value={searchText}
          onChangeText={setSearchText}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Tìm kiếm danh bạ"
        />
        {searchText.length > 0 && (
          <TouchableOpacity onPress={() => setSearchText('')} accessibilityRole="button">
            <Ionicons name="close-circle" size={19} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      {errorMessage ? (
        <View style={styles.centeredState}>
          <Text style={styles.stateTitle}>Không thể tải danh bạ</Text>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      ) : isLoading ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#3C69BC" />
          <Text style={styles.stateText}>Đang tải danh bạ...</Text>
        </View>
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={item => item.uid}
          renderItem={renderContact}
          contentContainerStyle={contacts.length === 0 ? styles.emptyList : styles.listContent}
          ItemSeparatorComponent={ContactSeparator}
          ListEmptyComponent={(
            <View style={styles.centeredState}>
              <Text style={styles.stateTitle}>
                {searchText ? 'Không tìm thấy người dùng' : 'Chưa có người dùng khác'}
              </Text>
              <Text style={styles.stateText}>
                {searchText ? 'Thử tìm bằng tên hoặc email khác.' : 'Danh bạ sẽ hiện ở đây khi có người đăng ký.'}
              </Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 26,
    fontWeight: 'bold',
    marginRight: 10,
  },
  contactCount: {
    minWidth: 26,
    overflow: 'hidden',
    borderRadius: 13,
    backgroundColor: '#EEF2FF',
    color: '#4F46E5',
    fontSize: 13,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 4,
    textAlign: 'center',
  },
  searchContainer: {
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
  },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 10,
    color: '#0F172A',
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: 16,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  contactItem: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 14,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E2E8F0',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0E7FF',
  },
  avatarInitials: {
    color: '#4338CA',
    fontSize: 16,
    fontWeight: '700',
  },
  statusDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  onlineDot: {
    backgroundColor: '#22C55E',
  },
  offlineDot: {
    backgroundColor: '#94A3B8',
  },
  infoContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  userName: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  statusText: {
    fontSize: 13,
  },
  onlineText: {
    color: '#16A34A',
  },
  offlineText: {
    color: '#64748B',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 66,
    backgroundColor: '#E2E8F0',
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  stateTitle: {
    color: '#334155',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  stateText: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
  },
});

function ContactSeparator() {
  return <View style={styles.separator} />;
}

export default DirectoryScreen;
