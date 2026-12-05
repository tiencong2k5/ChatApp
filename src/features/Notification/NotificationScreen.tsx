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
import { markConversationAsRead } from '../../services/firebase/chat';
import {
  subscribeToHomeConversations,
} from '../../services/firebase/homeConversations';
import type { HomeConversation } from '../../services/firebase/homeConversations';
import type { MainTabsParamList } from '../../navigation/navigation.types';

type Props = BottomTabScreenProps<MainTabsParamList, 'Notification'>;

const formatNotificationTime = (timestamp: number) => {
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
  const [conversations, setConversations] = useState<HomeConversation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.uid) {
      setConversations([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    const unsubscribe = subscribeToHomeConversations(
      user.uid,
      setConversations,
      error => {
        setErrorMessage(error.message);
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, [user?.uid]);

  const unreadConversations = useMemo(
    () => conversations.filter(conversation => conversation.unreadCount > 0),
    [conversations],
  );

  const openConversation = (conversation: HomeConversation) => {
    navigation.navigate('Chats', {
      screen: 'ChatDetailScreen',
      params: {
        conversationId: conversation.id,
        receiverId: conversation.receiverId,
        userName: conversation.name,
        avatar: conversation.avatarUrl,
      },
    });
  };

  const markAllAsRead = async () => {
    if (!user?.uid || isMarkingAllRead || unreadConversations.length === 0) {
      return;
    }

    setIsMarkingAllRead(true);
    try {
      await Promise.all(unreadConversations.map(conversation =>
        markConversationAsRead(conversation.id, user.uid),
      ));
    } catch (error) {
      Alert.alert(
        'Không thể cập nhật thông báo',
        error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.',
      );
    } finally {
      setIsMarkingAllRead(false);
    }
  };

  const renderNotification = ({ item }: { item: HomeConversation }) => (
    <TouchableOpacity
      style={styles.notificationItem}
      onPress={() => openConversation(item)}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`Mở tin nhắn chưa đọc từ ${item.name}`}
    >
      <View style={styles.avatarContainer}>
        {item.avatarUrl
          ? <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
          : (
            <View style={[styles.avatar, styles.avatarFallback]}>
              <Text style={styles.avatarInitial}>{getInitial(item.name)}</Text>
            </View>
          )
        }
      </View>
      <View style={styles.contentContainer}>
        <Text style={styles.contentText} numberOfLines={2}>
          <Text style={styles.userName}>{item.name} </Text>
          <Text style={styles.unreadContentText}>đã gửi tin nhắn: {item.lastMessage}</Text>
        </Text>
        <Text style={styles.timeText}>{formatNotificationTime(item.updatedAt)}</Text>
      </View>
      <View style={styles.trailing}>
        <View style={styles.unreadBadge}>
          <Text style={styles.unreadCount}>{item.unreadCount > 99 ? '99+' : item.unreadCount}</Text>
        </View>
        <View style={styles.blueDot} />
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Thông báo</Text>
        <TouchableOpacity
          onPress={markAllAsRead}
          disabled={isMarkingAllRead || unreadConversations.length === 0}
          accessibilityRole="button"
        >
          <Text
            style={[
              styles.markAllText,
              unreadConversations.length === 0 && styles.disabledMarkAllText,
            ]}
          >
            {isMarkingAllRead ? 'Đang cập nhật...' : 'Đọc tất cả'}
          </Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#0084FF" />
          <Text style={styles.stateText}>Đang tải thông báo...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centeredState}>
          <Text style={styles.errorText}>{errorMessage}</Text>
        </View>
      ) : (
        <FlatList
          data={unreadConversations}
          keyExtractor={item => item.id}
          renderItem={renderNotification}
          contentContainerStyle={unreadConversations.length === 0 && styles.emptyList}
          ItemSeparatorComponent={NotificationSeparator}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Bạn đã xem hết thông báo</Text>
              <Text style={styles.stateText}>Tin nhắn mới sẽ xuất hiện ở đây.</Text>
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
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 24,
    fontWeight: 'bold',
  },
  markAllText: {
    color: '#0084FF',
    fontSize: 14,
    fontWeight: '600',
  },
  disabledMarkAllText: {
    color: '#94A3B8',
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  notificationItem: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#EFF6FF',
  },
  avatarContainer: {
    marginRight: 12,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#E2E8F0',
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0E7FF',
  },
  avatarInitial: {
    color: '#4338CA',
    fontSize: 20,
    fontWeight: '700',
  },
  contentContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  contentText: {
    color: '#334155',
    fontSize: 14,
    lineHeight: 20,
  },
  userName: {
    color: '#0F172A',
    fontWeight: '700',
  },
  unreadContentText: {
    color: '#334155',
    fontWeight: '600',
  },
  timeText: {
    color: '#0084FF',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 5,
  },
  trailing: {
    alignItems: 'center',
    gap: 8,
    marginLeft: 8,
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 11,
    backgroundColor: '#0084FF',
    paddingHorizontal: 6,
  },
  unreadCount: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  blueDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#0084FF',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E2E8F0',
    marginLeft: 82,
  },
  centeredState: {
    flex: 1,
    alignItems: 'center',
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
    fontSize: 14,
    textAlign: 'center',
  },
});

export default NotificationScreen;
