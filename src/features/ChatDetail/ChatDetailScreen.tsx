import Geolocation from '@react-native-community/geolocation';
import Ionicons from '@react-native-vector-icons/ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  PermissionsAndroid,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../Context/AuthContext';
import {
  ChatMessage,
  ensureDirectConversation,
  sendChatMessage,
  subscribeToChatMessages,
  subscribeToUserStatus,
} from '../../services/firebase/chat';
import type { ChatStackParamList } from '../../navigation/navigation.types';

type Props = NativeStackScreenProps<ChatStackParamList, 'ChatDetailScreen'>;

const formatMessageTime = (timestamp: number) => {
  if (!timestamp) {
    return '';
  }
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getErrorMessage = (error: unknown) => {
  if (error && typeof error === 'object' && 'code' in error && error.code === 1) {
    return 'Bạn đã từ chối quyền truy cập vị trí.';
  }
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.';
};

const ChatDetailScreen = ({ route, navigation }: Props) => {
  const { conversationId, receiverId, userName, avatar } = route.params;
  const { user: currentUser } = useAuth();
  const currentUid = currentUser?.uid;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isOnline, setIsOnline] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    if (!currentUid || !receiverId) {
      setErrorMessage('Không xác định được người dùng của cuộc trò chuyện.');
      return;
    }

    let active = true;
    let unsubscribeMessages: (() => void) | undefined;
    let unsubscribeStatus: (() => void) | undefined;
    setIsReady(false);
    setErrorMessage(null);

    const startConversation = async () => {
      await ensureDirectConversation(conversationId, currentUid, receiverId);
      if (!active) {
        return;
      }

      unsubscribeMessages = subscribeToChatMessages(
        conversationId,
        currentUid,
        nextMessages => setMessages(nextMessages),
        error => setErrorMessage(error.message),
      );
      unsubscribeStatus = subscribeToUserStatus(
        receiverId,
        setIsOnline,
        error => console.error('Could not read chat partner presence.', error),
      );
      setIsReady(true);
    };

    startConversation().catch(error => {
      if (active) {
        setErrorMessage(getErrorMessage(error));
      }
    });

    return () => {
      active = false;
      unsubscribeMessages?.();
      unsubscribeStatus?.();
    };
  }, [conversationId, currentUid, receiverId]);

  const sendMessage = async (text: string, location?: { latitude: number; longitude: number }) => {
    if (!currentUid || !receiverId || !isReady || isSending || !text.trim()) {
      return;
    }

    setIsSending(true);
    try {
      await sendChatMessage({
        conversationId,
        senderId: currentUid,
        receiverId,
        type: location ? 'location' : 'text',
        text,
        ...location,
      });
      if (!location) {
        setInputText('');
      }
    } catch (error) {
      Alert.alert('Không gửi được tin nhắn', getErrorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  const handleSendMessage = () => {
    const text = inputText.trim();
    if (text) {
      sendMessage(text);
    }
  };

  const handleShareLocation = async () => {
    if (!currentUid || !receiverId || !isReady || isSharingLocation) {
      return;
    }

    setIsSharingLocation(true);
    try {
      let enableHighAccuracy = true;
      if (Platform.OS === 'android') {
        const permissions = await PermissionsAndroid.requestMultiple([
          PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
        ]);
        enableHighAccuracy =
          permissions[PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION] ===
          PermissionsAndroid.RESULTS.GRANTED;
        const hasLocationPermission =
          enableHighAccuracy ||
          permissions[PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION] ===
            PermissionsAndroid.RESULTS.GRANTED;

        if (!hasLocationPermission) {
          Alert.alert('Chưa được cấp quyền', 'Bạn cần cho phép truy cập vị trí để gửi vị trí.');
          return;
        }
      } else if (Platform.OS === 'ios') {
        await new Promise<void>((resolve, reject) => {
          Geolocation.requestAuthorization(resolve, error => reject(error));
        });
      }

      const position = await new Promise<{
        coords: { latitude: number; longitude: number };
      }>((resolve, reject) => {
        Geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy,
          timeout: 15_000,
          maximumAge: 10_000,
        });
      });

      await sendMessage('Đã gửi vị trí', {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch (error) {
      Alert.alert(
        'Không thể lấy vị trí',
        getErrorMessage(error) || 'Vui lòng kiểm tra quyền truy cập vị trí.',
      );
    } finally {
      setIsSharingLocation(false);
    }
  };

  const openLocation = async (item: ChatMessage) => {
    if (typeof item.latitude !== 'number' || typeof item.longitude !== 'number') {
      return;
    }

    const mapUrl = `https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`;
    try {
      await Linking.openURL(mapUrl);
    } catch (error) {
      Alert.alert('Không mở được bản đồ', getErrorMessage(error));
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isMine = item.senderId === currentUid;

    return (
      <View style={[styles.messageRow, isMine ? styles.myMessageRow : styles.otherMessageRow]}>
        {!isMine && (
          avatar
            ? <Image source={{ uri: avatar }} style={styles.messageAvatar} />
            : <View style={[styles.messageAvatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>{userName.charAt(0).toUpperCase()}</Text>
              </View>
        )}
        <View style={[styles.bubble, isMine ? styles.myBubble : styles.otherBubble]}>
          {item.type === 'location' ? (
            <TouchableOpacity
              style={styles.locationMessage}
              onPress={() => openLocation(item)}
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel="Mở vị trí trên Google Maps"
            >
              <Ionicons name="location" size={22} color={isMine ? '#FFFFFF' : '#2563EB'} />
              <View style={styles.locationTextContainer}>
                <Text style={[styles.messageText, isMine ? styles.myMessageText : styles.otherMessageText]}>
                  Vị trí được chia sẻ
                </Text>
                <Text style={[styles.locationHint, isMine ? styles.myTimeText : styles.otherTimeText]}>
                  Nhấn để mở Google Maps
                </Text>
              </View>
            </TouchableOpacity>
          ) : (
            <Text style={[styles.messageText, isMine ? styles.myMessageText : styles.otherMessageText]}>
              {item.text}
            </Text>
          )}
          <Text style={[styles.timeText, isMine ? styles.myTimeText : styles.otherTimeText]}>
            {formatMessageTime(item.createdAt)}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />

      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={26} color="#0084FF" />
        </TouchableOpacity>

        <View style={styles.headerUserInfo}>
          <View style={styles.headerAvatarContainer}>
            {avatar
              ? <Image source={{ uri: avatar }} style={styles.headerAvatar} />
              : (
                <View style={[styles.headerAvatar, styles.avatarFallback]}>
                  <Text style={styles.avatarInitial}>{userName.charAt(0).toUpperCase()}</Text>
                </View>
              )
            }
            <View style={[styles.statusDot, isOnline ? styles.onlineDot : styles.offlineDot]} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.headerName} numberOfLines={1}>{userName}</Text>
            <Text style={[styles.headerStatus, isOnline && styles.onlineText]}>
              {isOnline ? 'Đang hoạt động' : 'Ngoại tuyến'}
            </Text>
          </View>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.chatContainer}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={item => item.id}
          renderItem={renderMessage}
          contentContainerStyle={[
            styles.messageListContent,
            messages.length === 0 && styles.emptyMessageList,
          ]}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              {errorMessage ? (
                <Text style={styles.errorText}>{errorMessage}</Text>
              ) : (
                <Text style={styles.emptyText}>Bắt đầu cuộc trò chuyện với {userName}</Text>
              )}
            </View>
          )}
          ListHeaderComponent={errorMessage && messages.length > 0
            ? <Text style={styles.errorBanner}>{errorMessage}</Text>
            : undefined}
        />

        <View style={styles.inputBar}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleShareLocation}
            disabled={!isReady || isSharingLocation}
            accessibilityRole="button"
            accessibilityLabel="Gửi vị trí hiện tại"
          >
            {isSharingLocation
              ? <ActivityIndicator size="small" color="#2563EB" />
              : <Ionicons name="location" size={22} color="#2563EB" />
            }
          </TouchableOpacity>
          <TextInput
            style={styles.input}
            placeholder="Nhắn tin..."
            placeholderTextColor="#94A3B8"
            value={inputText}
            onChangeText={setInputText}
            multiline
            editable={isReady && !isSending}
            onSubmitEditing={handleSendMessage}
            returnKeyType="send"
          />
          <TouchableOpacity
            style={[styles.sendButton, (!inputText.trim() || !isReady || isSending) && styles.disabledButton]}
            onPress={handleSendMessage}
            disabled={!inputText.trim() || !isReady || isSending}
            accessibilityRole="button"
            accessibilityLabel="Gửi tin nhắn"
          >
            {isSending
              ? <ActivityIndicator size="small" color="#FFFFFF" />
              : <Ionicons name="send" size={18} color="#FFFFFF" />
            }
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default ChatDetailScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    width: 38,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerUserInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 2,
  },
  headerAvatarContainer: {
    position: 'relative',
    marginRight: 10,
  },
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0E7FF',
  },
  avatarInitial: {
    color: '#4338CA',
    fontSize: 16,
    fontWeight: '700',
  },
  statusDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  onlineDot: {
    backgroundColor: '#22C55E',
  },
  offlineDot: {
    backgroundColor: '#94A3B8',
  },
  headerText: {
    flex: 1,
  },
  headerName: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  headerStatus: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  onlineText: {
    color: '#16A34A',
  },
  chatContainer: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  messageListContent: {
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  emptyMessageList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  emptyText: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 14,
    textAlign: 'center',
  },
  errorBanner: {
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    padding: 10,
    borderRadius: 8,
    marginBottom: 8,
    fontSize: 13,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
  },
  myMessageRow: {
    justifyContent: 'flex-end',
  },
  otherMessageRow: {
    justifyContent: 'flex-start',
  },
  messageAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 7,
    marginBottom: 2,
  },
  bubble: {
    maxWidth: '80%',
    borderRadius: 18,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  myBubble: {
    backgroundColor: '#0084FF',
    borderBottomRightRadius: 4,
  },
  otherBubble: {
    backgroundColor: '#E2E8F0',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 20,
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  otherMessageText: {
    color: '#0F172A',
  },
  timeText: {
    fontSize: 10,
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  myTimeText: {
    color: 'rgba(255,255,255,0.72)',
  },
  otherTimeText: {
    color: '#64748B',
  },
  locationMessage: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 175,
  },
  locationTextContainer: {
    marginLeft: 8,
  },
  locationHint: {
    fontSize: 11,
    marginTop: 2,
  },
  inputBar: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
  },
  actionButton: {
    width: 38,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 40,
    marginHorizontal: 6,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
    color: '#0F172A',
    fontSize: 15,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0084FF',
  },
  disabledButton: {
    opacity: 0.5,
  },
});
