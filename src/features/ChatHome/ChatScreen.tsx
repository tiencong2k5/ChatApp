import { Search } from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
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
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../Context/AuthContext';
import { subscribeToHomeConversations } from '../../services/firebase/homeConversations';
import type { HomeConversation } from '../../services/firebase/homeConversations';
import type { ChatStackParamList } from '../../navigation/navigation.types';
import type { MainTabsParamList } from '../../navigation/navigation.types';

type Props = NativeStackScreenProps<ChatStackParamList, 'ChatHome'>;

const formatConversationTime = (timestamp: number) => {
  if (!timestamp) {
    return '';
  }

  const date = new Date(timestamp);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Hôm qua';
  }

  return date.toLocaleDateString([], { day: '2-digit', month: '2-digit' });
};

const getInitials = (name: string) =>
  name.trim().split(/\s+/).slice(-2).map(part => part.charAt(0)).join('').toUpperCase();

function ChatScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<HomeConversation[]>([]);
  const [searchText, setSearchText] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const currentUid = user?.uid;
    if (!currentUid) {
      setConversations([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    const unsubscribe = subscribeToHomeConversations(
      currentUid,
      nextConversations => {
        setConversations(nextConversations);
        setIsLoading(false);
        setErrorMessage(null);
      },
      error => {
        setErrorMessage(error.message);
        setIsLoading(false);
      },
    );

    return unsubscribe;
  }, [user?.uid]);

  const filteredConversations = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    return conversations.filter(conversation =>
      !query ||
      conversation.name.toLocaleLowerCase().includes(query) ||
      conversation.lastMessage.toLocaleLowerCase().includes(query),
    );
  }, [conversations, searchText]);

  const openConversation = (conversation: HomeConversation) => {
    navigation.navigate('ChatDetailScreen', {
      conversationId: conversation.id,
      receiverId: conversation.receiverId,
      userName: conversation.name,
      avatar: conversation.avatarUrl,
      memberIds: conversation.memberIds,
    });
  };

  const openCreateGroup = () => navigation.navigate('CreateGroup');

  const openDirectory = () => {
    navigation
      .getParent<BottomTabNavigationProp<MainTabsParamList>>()
      ?.navigate('People');
  };

  const renderConversation = ({ item }: { item: HomeConversation }) => {
    const hasUnread = item.unreadCount > 0;

    return (
      <TouchableOpacity
        style={styles.conversationItem}
        activeOpacity={0.7}
        onPress={() => openConversation(item)}
        accessibilityRole="button"
        accessibilityLabel={`Mở đoạn chat với ${item.name}`}
      >
        <View style={styles.avatarContainer}>
          {item.avatarUrl
            ? <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
            : (
              <View style={[styles.avatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitials}>{getInitials(item.name)}</Text>
              </View>
            )
          }
        </View>

        <View style={styles.chatInfo}>
          <View style={styles.row}>
            <Text
              style={[styles.userName, hasUnread && styles.unreadText]}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            <Text style={[styles.time, hasUnread && styles.unreadText]}>
              {formatConversationTime(item.updatedAt)}
            </Text>
          </View>
          <View style={styles.row}>
            <Text
              style={[styles.lastMessage, hasUnread && styles.unreadText]}
              numberOfLines={1}
            >
              {item.lastMessage}
            </Text>
            {hasUnread && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadCount}>
                  {item.unreadCount > 99 ? '99+' : item.unreadCount}
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Đoạn chat</Text>
        <TouchableOpacity
          style={styles.newChatButton}
          onPress={openDirectory}
          accessibilityRole="button"
          accessibilityLabel="Bắt đầu cuộc trò chuyện mới"
        >
          <Text style={styles.newChatButtonText}>＋ Tin nhắn mới</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.createGroupButton}
          onPress={openCreateGroup}
          accessibilityRole="button"
          accessibilityLabel="Tạo nhóm mới"
        >
          <Text style={styles.createGroupButtonText}>＋ Nhóm</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <Search size={20} color="#64748B" />
        <TextInput
          style={styles.searchInput}
          placeholder="Tìm kiếm cuộc trò chuyện"
          placeholderTextColor="#94A3B8"
          value={searchText}
          onChangeText={setSearchText}
          autoCapitalize="none"
          returnKeyType="search"
          accessibilityLabel="Tìm kiếm cuộc trò chuyện"
        />
      </View>

      {isLoading ? (
        <View style={styles.centeredState}>
          <ActivityIndicator size="large" color="#0084FF" />
          <Text style={styles.stateText}>Đang tải cuộc trò chuyện...</Text>
        </View>
      ) : errorMessage ? (
        <View style={styles.centeredState}>
          <Text style={styles.errorTitle}>Không thể tải cuộc trò chuyện</Text>
          <Text style={styles.errorMessage}>{errorMessage}</Text>
        </View>
      ) : (
        <FlatList
          data={filteredConversations}
          keyExtractor={item => item.id}
          renderItem={renderConversation}
          contentContainerStyle={
            filteredConversations.length === 0 ? styles.emptyList : styles.listContent
          }
          ItemSeparatorComponent={ConversationSeparator}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>
                {searchText ? 'Không tìm thấy cuộc trò chuyện' : 'Chưa có cuộc trò chuyện'}
              </Text>
              <Text style={styles.stateText}>
                {searchText
                  ? 'Thử tìm bằng tên người dùng khác.'
                  : 'Chọn một người trong danh bạ để bắt đầu cuộc trò chuyện.'}
              </Text>
              {!searchText && (
                <TouchableOpacity
                  style={styles.emptyStateButton}
                  onPress={openDirectory}
                  accessibilityRole="button"
                >
                  <Text style={styles.emptyStateButtonText}>Mở danh bạ</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

function ConversationSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 16,
  },
  headerTitle: {
    color: '#0F172A',
    fontSize: 28,
    fontWeight: '700',
  },
  newChatButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: '#E8F3FF',
  },
  newChatButtonText: {
    color: '#0084FF',
    fontSize: 13,
    fontWeight: '700',
  },
  createGroupButton: {
    marginLeft: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
  },
  createGroupButtonText: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '700',
  },
  searchContainer: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
    color: '#0F172A',
    fontSize: 15,
  },
  listContent: {
    paddingHorizontal: 16,
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  conversationItem: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  avatarContainer: {
    width: 54,
    height: 54,
    marginRight: 12,
    borderRadius: 27,
    backgroundColor: '#CBD5E1',
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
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
  chatInfo: {
    flex: 1,
    minHeight: 54,
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  userName: {
    flex: 1,
    marginBottom: 5,
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '600',
  },
  time: {
    marginBottom: 5,
    color: '#94A3B8',
    fontSize: 11,
  },
  lastMessage: {
    flex: 1,
    color: '#64748B',
    fontSize: 14,
  },
  unreadText: {
    color: '#0F172A',
    fontWeight: '700',
  },
  unreadBadge: {
    minWidth: 21,
    height: 21,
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
  emptyState: {
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#334155',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyStateButton: {
    marginTop: 16,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: '#0084FF',
  },
  emptyStateButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  errorTitle: {
    color: '#B91C1C',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  errorMessage: {
    color: '#B91C1C',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 8,
  },
  stateText: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
  },
});

export default ChatScreen;
