import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../Context/AuthContext';
import type { MainTabsParamList } from '../../navigation/navigation.types';
import {
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
} from '../../services/firebase/notificationService';
import type { ChatNotification } from '../../services/firebase/notificationService';
import { subscribeToUsers } from '../../services/firebase/users';
import type { RealtimeUser } from '../../types/realtimeUser.type';

type Props = BottomTabScreenProps<MainTabsParamList, 'Notification'>;

const formatTime = (timestamp: number) => {
  if (!timestamp) {
    return '';
  }
  const date = new Date(timestamp);
  const today = new Date();
  return date.toDateString() === today.toDateString()
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
};

const getInitial = (name: string) => name.trim().charAt(0).toUpperCase();

function NotificationScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<ChatNotification[]>([]);
  const [users, setUsers] = useState<RealtimeUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) {
      setNotifications([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    const unsubscribeNotifications = subscribeToNotifications(
      user.uid,
      nextNotifications => {
        setNotifications(nextNotifications);
        setIsLoading(false);
      },
      error => {
        setErrorMessage(error.message);
        setIsLoading(false);
      },
    );
    const unsubscribeUsers = subscribeToUsers(setUsers, error => {
      setErrorMessage(error.message);
    });

    return () => {
      unsubscribeNotifications();
      unsubscribeUsers();
    };
  }, [user?.uid]);

  const usersById = useMemo(() => new Map(users.map(item => [item.uid, item])), [users]);
  const unreadCount = useMemo(
    () => notifications.filter(notification => !notification.read).length,
    [notifications],
  );

  const openNotification = async (item: ChatNotification) => {
    if (!user?.uid) {
      return;
    }
    try {
      if (!item.read) {
        await markNotificationRead(user.uid, item.id);
      }
      const sender = usersById.get(item.fromUid);
      navigation.navigate('Chats', {
        screen: 'ChatDetailScreen',
        params: {
          conversationId: item.convId,
          receiverId: null,
          userName: sender?.fullName || 'Cuộc trò chuyện',
          avatar: sender?.avatar || null,
        },
      });
    } catch (error) {
      Alert.alert(
        'Không mở được thông báo',
        error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.',
      );
    }
  };

  const markAllRead = async () => {
    if (!user?.uid || isUpdating || unreadCount === 0) {
      return;
    }
    setIsUpdating(true);
    try {
      await markAllNotificationsRead(user.uid, notifications);
    } catch (error) {
      Alert.alert(
        'Không thể cập nhật thông báo',
        error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.',
      );
    } finally {
      setIsUpdating(false);
    }
  };

  const renderNotification = ({ item }: { item: ChatNotification }) => {
    const sender = usersById.get(item.fromUid);
    const name = sender?.fullName || 'Người dùng';
    const icon = item.type === 'group_added' ? 'people' : item.type === 'reaction' ? 'heart' : 'chatbubble';
    return (
      <TouchableOpacity
        style={[styles.notificationItem, !item.read && styles.unreadItem]}
        onPress={() => openNotification(item)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Mở thông báo từ ${name}`}
      >
        {sender?.avatar
          ? <Image source={{ uri: sender.avatar }} style={styles.avatar} />
          : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarInitial}>{getInitial(name)}</Text>
            </View>
          )
        }
        <View style={styles.content}>
          <Text style={styles.message} numberOfLines={2}>
            <Text style={styles.senderName}>{name}: </Text>
            {item.text}
          </Text>
          <Text style={styles.time}>{formatTime(item.createdAt)}</Text>
        </View>
        <View style={styles.trailing}>
          <Text style={styles.typeIcon}>{icon === 'people' ? '👥' : icon === 'heart' ? '❤️' : '💬'}</Text>
          {!item.read && <View style={styles.unreadDot} />}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Thông báo</Text>
        <TouchableOpacity
          onPress={markAllRead}
          disabled={isUpdating || unreadCount === 0}
          accessibilityRole="button"
        >
          <Text style={[styles.markAll, unreadCount === 0 && styles.disabledMarkAll]}>
            {isUpdating ? 'Đang cập nhật…' : 'Đánh dấu tất cả đã đọc'}
          </Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#0084FF" />
          <Text style={styles.stateText}>Đang tải thông báo...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={item => item.id}
          renderItem={renderNotification}
          ItemSeparatorComponent={NotificationSeparator}
          contentContainerStyle={notifications.length === 0 && styles.emptyList}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Chưa có thông báo</Text>
              <Text style={styles.stateText}>Tin nhắn và hoạt động mới sẽ hiện ở đây.</Text>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function NotificationSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 24,
    fontWeight: '700',
  },
  markAll: {
    color: '#0084FF',
    fontSize: 12,
    fontWeight: '600',
  },
  disabledMarkAll: {
    color: '#94A3B8',
  },
  notificationItem: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  unreadItem: {
    backgroundColor: '#EFF6FF',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E2E8F0',
    marginRight: 12,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0E7FF',
  },
  avatarInitial: {
    color: '#4338CA',
    fontSize: 19,
    fontWeight: '700',
  },
  content: {
    flex: 1,
  },
  message: {
    color: '#334155',
    fontSize: 14,
    lineHeight: 20,
  },
  senderName: {
    color: '#0F172A',
    fontWeight: '700',
  },
  time: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 5,
  },
  trailing: {
    alignItems: 'center',
    marginLeft: 8,
  },
  typeIcon: {
    fontSize: 17,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0084FF',
    marginTop: 6,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
    marginLeft: 80,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyState: {
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#334155',
    fontSize: 16,
    fontWeight: '600',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  stateText: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 14,
    textAlign: 'center',
  },
});

export default NotificationScreen;
