import Clipboard from '@react-native-clipboard/clipboard';
import Geolocation from '@react-native-community/geolocation';
import Ionicons from '@react-native-vector-icons/ionicons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  launchCamera,
  launchImageLibrary,
} from 'react-native-image-picker';
import type { Asset, ImagePickerResponse } from 'react-native-image-picker';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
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
  ChatConversation,
  ensureDirectConversation,
  loadOlderChatMessages,
  loadChatMessagesAround,
  loadChatMessage,
  markConversationAsRead,
  registerTypingOnDisconnect,
  recallChatMessage,
  sendChatMessage,
  setActiveConversation,
  setChatMessageReaction,
  setUserTyping,
  subscribeToChatMessages,
  subscribeToChatMessage,
  subscribeToConversation,
  subscribeToReadStatuses,
  subscribeToTyping,
  subscribeToUserStatus,
  createMessageReply,
  searchChatMessages,
  UserStatus,
} from '../../services/firebase/chat';
import { uploadChatImage } from '../../services/firebase/uploadService';
import { subscribeToUsers } from '../../services/firebase/users';
import type { RealtimeUser } from '../../types/realtimeUser.type';
import type { ChatStackParamList } from '../../navigation/navigation.types';
import GroupManagementModal from './GroupManagementModal';

type Props = NativeStackScreenProps<ChatStackParamList, 'ChatDetailScreen'>;
type PendingImage = {
  asset: Asset;
  status: 'uploading' | 'failed';
  error?: string;
  replyTo?: ChatMessage['replyTo'];
};

type SearchResult = ChatMessage;

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢'];

const formatMessageTime = (timestamp: number) => timestamp
  ? new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  : '';

const formatLastActive = (lastChanged: number | null, now: number) => {
  if (!lastChanged) {
    return 'Ngoại tuyến';
  }
  const minutes = Math.max(0, Math.floor((now - lastChanged) / 60_000));
  return minutes < 1
    ? 'Hoạt động dưới 1 phút trước'
    : `Hoạt động ${minutes} phút trước`;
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

const mergeMessages = (current: ChatMessage[], incoming: ChatMessage[]) => {
  const merged = new Map(current.map(message => [message.id, message]));
  incoming.forEach(message => merged.set(message.id, message));
  return [...merged.values()].sort((left, right) =>
    left.createdAt - right.createdAt || left.id.localeCompare(right.id),
  );
};

const ChatDetailScreen = ({ route, navigation }: Props) => {
  const { conversationId, receiverId, userName } = route.params;
  const { user: currentUser } = useAuth();
  const currentUid = currentUser?.uid;
  const [conversation, setConversation] = useState<ChatConversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [users, setUsers] = useState<RealtimeUser[]>([]);
  const [peerStatus, setPeerStatus] = useState<UserStatus>({ state: 'offline', lastChanged: null });
  const [typingUids, setTypingUids] = useState<string[]>([]);
  const [readStatuses, setReadStatuses] = useState<Record<string, number>>({});
  const [inputText, setInputText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage['replyTo']>();
  const [isReady, setIsReady] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [pendingImage, setPendingImage] = useState<PendingImage | null>(null);
  const [fullImageUrl, setFullImageUrl] = useState<string | null>(null);
  const [selectedMessage, setSelectedMessage] = useState<ChatMessage | null>(null);
  const [isGroupManagementVisible, setIsGroupManagementVisible] = useState(false);
  const [isSearchVisible, setIsSearchVisible] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(Date.now());
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isNearBottomRef = useRef(true);
  const initialScrollDoneRef = useRef(false);
  const loadingOlderRef = useRef(false);
  const forceScrollRef = useRef(false);
  const olderMessageUnsubsRef = useRef(new Map<string, () => void>());
  const memberIdsRef = useRef<string[]>([]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const memberIds = useMemo(
    () => Object.entries(conversation?.members ?? {})
      .filter(([, isMember]) => isMember)
      .map(([uid]) => uid),
    [conversation?.members],
  );
  memberIdsRef.current = memberIds;
  const peerUid = receiverId || memberIds.find(uid => uid !== currentUid) || null;
  const usersById = useMemo(() => new Map(users.map(item => [item.uid, item])), [users]);
  const peer = peerUid ? usersById.get(peerUid) : undefined;
  const isGroup = conversation?.type === 'group' || memberIds.length > 2;
  const title = isGroup
    ? conversation?.name || userName
    : peer?.fullName || userName;
  const headerStatus = isGroup
    ? `${memberIds.filter(uid => usersById.get(uid)?.status.state === 'online').length} thành viên đang hoạt động`
    : peerStatus.state === 'online'
      ? 'Đang hoạt động'
      : formatLastActive(peerStatus.lastChanged, currentTime);
  const lastOwnMessage = [...messages].reverse().find(message => message.senderId === currentUid);

  useEffect(() => {
    if (!currentUid) {
      setErrorMessage('Không xác định được tài khoản đang đăng nhập.');
      return;
    }

    let active = true;
    const unsubscribers: Array<() => void> = [];
    const olderUnsubscribers = olderMessageUnsubsRef.current;
    let cleanupTypingPresence: (() => Promise<void>) | undefined;
    setIsReady(false);
    setErrorMessage(null);
    setMessages([]);
    setConversation(null);
    initialScrollDoneRef.current = false;
    setHasOlderMessages(true);

    const start = async () => {
      if (receiverId) {
        await ensureDirectConversation(conversationId, currentUid, receiverId);
      }
      cleanupTypingPresence = await registerTypingOnDisconnect(conversationId, currentUid);
      if (!active) {
        await cleanupTypingPresence();
        return;
      }

      await Promise.all([
        setActiveConversation(conversationId, currentUid, true),
        markConversationAsRead(conversationId, currentUid),
      ]);
      if (!active) {
        return;
      }

      unsubscribers.push(subscribeToConversation(
        conversationId,
        nextConversation => {
          setConversation(nextConversation);
          if (!nextConversation) {
            setErrorMessage('Không tìm thấy cuộc trò chuyện trong Firebase.');
            return;
          }
          setErrorMessage(null);
        },
        error => setErrorMessage(error.message),
      ));
      unsubscribers.push(subscribeToChatMessages(
        conversationId,
        nextMessages => {
          setMessages(current => mergeMessages(current, nextMessages));
          if (nextMessages.some(message =>
            message.receiverId === currentUid && !message.seen,
          )) {
            markConversationAsRead(conversationId, currentUid)
              .catch(error => setErrorMessage(getErrorMessage(error)));
          }
          if (nextMessages.length < 20) {
            setHasOlderMessages(false);
          }
        },
        error => setErrorMessage(error.message),
      ));
      unsubscribers.push(subscribeToTyping(
        conversationId,
        currentUid,
        typing => setTypingUids(typing.filter(uid => memberIdsRef.current.includes(uid))),
        error => setErrorMessage(error.message),
      ));
      unsubscribers.push(subscribeToReadStatuses(
        conversationId,
        setReadStatuses,
        error => setErrorMessage(error.message),
      ));
      unsubscribers.push(subscribeToUsers(setUsers, error => setErrorMessage(error.message)));
      setIsReady(true);
    };

    start().catch(error => {
      if (active) {
        setErrorMessage(getErrorMessage(error));
      }
    });

    return () => {
      active = false;
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      unsubscribers.forEach(unsubscribe => unsubscribe());
      olderUnsubscribers.forEach(unsubscribe => unsubscribe());
      olderUnsubscribers.clear();
      if (currentUid) {
        if (cleanupTypingPresence) {
          cleanupTypingPresence()
            .catch(error => console.error('Could not clear typing state.', error));
        } else {
          setUserTyping(conversationId, currentUid, false)
            .catch(error => console.error('Could not clear typing state.', error));
        }
        setActiveConversation(conversationId, currentUid, false)
          .catch(error => console.error('Could not clear active conversation state.', error));
      }
    };
  }, [conversationId, currentUid, receiverId]);

  useEffect(() => {
    if (!peerUid || isGroup) {
      setPeerStatus({ state: 'offline', lastChanged: null });
      return;
    }
    return subscribeToUserStatus(
      peerUid,
      setPeerStatus,
      error => setErrorMessage(error.message),
    );
  }, [isGroup, peerUid]);

  useEffect(() => {
    if (!initialScrollDoneRef.current && messages.length > 0) {
      listRef.current?.scrollToEnd({ animated: false });
      initialScrollDoneRef.current = true;
      return;
    }
    if (forceScrollRef.current || isNearBottomRef.current) {
      listRef.current?.scrollToEnd({ animated: true });
      forceScrollRef.current = false;
    }
  }, [messages.length]);

  const stopTyping = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (currentUid) {
      setUserTyping(conversationId, currentUid, false)
        .catch(error => setErrorMessage(getErrorMessage(error)));
    }
  }, [conversationId, currentUid]);

  const handleTextChange = (text: string) => {
    setInputText(text);
    if (!currentUid || !isReady) {
      return;
    }
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    if (!text.trim()) {
      stopTyping();
      return;
    }
    setUserTyping(conversationId, currentUid, true)
      .catch(error => setErrorMessage(getErrorMessage(error)));
    typingTimerRef.current = setTimeout(stopTyping, 3000);
  };

  const sendMessage = async (
    type: 'text' | 'location',
    text: string,
    location?: { latitude: number; longitude: number },
  ) => {
    if (!currentUid || !isReady || isSending || (type === 'text' && !text.trim())) {
      return;
    }

    stopTyping();
    setIsSending(true);
    forceScrollRef.current = true;
    try {
      await sendChatMessage({
        conversationId,
        senderId: currentUid,
        senderName: currentUser?.displayName || currentUser?.email || 'Bạn',
        type,
        text,
        ...location,
        replyTo: type === 'text' ? replyTo : undefined,
      });
      if (type === 'text') {
        setInputText('');
        setReplyTo(undefined);
      }
    } catch (error) {
      Alert.alert('Không gửi được tin nhắn', getErrorMessage(error));
    } finally {
      setIsSending(false);
    }
  };

  const handleShareLocation = async () => {
    if (!currentUid || !isReady || isSharingLocation) {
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
      await sendMessage('location', 'Đã gửi vị trí', {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      });
    } catch (error) {
      Alert.alert('Không thể lấy vị trí', getErrorMessage(error));
    } finally {
      setIsSharingLocation(false);
    }
  };

  const uploadAndSendImage = async (
    asset: Asset,
    imageReplyTo: ChatMessage['replyTo'] = replyTo,
  ) => {
    if (!currentUid || !isReady || !asset.uri) {
      return;
    }

    setPendingImage({ asset, status: 'uploading', replyTo: imageReplyTo });
    forceScrollRef.current = true;
    try {
      const imageUrl = await uploadChatImage(
        asset.uri,
        asset.fileName || undefined,
        asset.type || undefined,
      );
      await sendChatMessage({
        conversationId,
        senderId: currentUid,
        senderName: currentUser?.displayName || currentUser?.email || 'Bạn',
        type: 'image',
        text: '',
        imageUrl,
        replyTo: imageReplyTo,
      });
      setPendingImage(null);
      setReplyTo(undefined);
    } catch (error) {
      setPendingImage({
        asset,
        status: 'failed',
        error: getErrorMessage(error),
        replyTo: imageReplyTo,
      });
    }
  };

  const selectImage = async (useCamera: boolean) => {
    if (useCamera && Platform.OS === 'android') {
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Chưa được cấp quyền', 'Bạn cần cho phép camera để chụp ảnh.');
        return;
      }
    }

    const options = {
      mediaType: 'photo' as const,
      maxWidth: 1024,
      maxHeight: 1024,
      quality: 0.8 as const,
      includeBase64: false,
    };
    const response: ImagePickerResponse = useCamera
      ? await launchCamera(options)
      : await launchImageLibrary(options);
    if (response.didCancel) {
      return;
    }
    if (response.errorCode) {
      Alert.alert(
        response.errorCode === 'camera_unavailable' ? 'Camera không khả dụng' : 'Không chọn được ảnh',
        response.errorMessage || 'Vui lòng kiểm tra quyền truy cập ảnh/camera.',
      );
      return;
    }
    const asset = response.assets?.[0];
    if (asset?.uri) {
      await uploadAndSendImage(asset);
    }
  };

  const showImageOptions = () => {
    Alert.alert('Gửi ảnh', 'Chọn cách thêm ảnh vào cuộc trò chuyện.', [
      { text: 'Chụp ảnh', onPress: () => { selectImage(true).catch(error => Alert.alert('Không mở được camera', getErrorMessage(error))); } },
      { text: 'Chọn từ thư viện', onPress: () => { selectImage(false).catch(error => Alert.alert('Không mở được thư viện', getErrorMessage(error))); } },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const openLocation = async (message: ChatMessage) => {
    if (typeof message.latitude !== 'number' || typeof message.longitude !== 'number') {
      return;
    }
    try {
      await Linking.openURL(
        `https://www.google.com/maps/search/?api=1&query=${message.latitude},${message.longitude}`,
      );
    } catch (error) {
      Alert.alert('Không mở được bản đồ', getErrorMessage(error));
    }
  };

  const handleMessageLongPress = (message: ChatMessage) => {
    setSelectedMessage(message);
  };

  const handleSearch = async () => {
    if (!searchText.trim() || isSearching) {
      return;
    }
    setIsSearching(true);
    try {
      setSearchResults(await searchChatMessages(conversationId, searchText));
    } catch (error) {
      Alert.alert('Không thể tìm kiếm', getErrorMessage(error));
    } finally {
      setIsSearching(false);
    }
  };

  const openSearchResult = async (message: SearchResult) => {
    setIsSearchVisible(false);
    try {
      const around = await loadChatMessagesAround(conversationId, message);
      around.forEach(aroundMessage => {
        if (olderMessageUnsubsRef.current.has(aroundMessage.id)) {
          return;
        }
        olderMessageUnsubsRef.current.set(aroundMessage.id, subscribeToChatMessage(
          conversationId,
          aroundMessage.id,
          updatedMessage => setMessages(current => mergeMessages(current, [updatedMessage])),
          error => setErrorMessage(error.message),
        ));
      });
      isNearBottomRef.current = false;
      setMessages(current => mergeMessages(current, around));
      setTimeout(() => {
        const index = mergeMessages(messages, around).findIndex(item => item.id === message.id);
        if (index >= 0) {
          listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
        }
      }, 120);
    } catch (error) {
      Alert.alert('Không thể mở tin nhắn', getErrorMessage(error));
    }
  };

  const openReplyTarget = async (messageId: string) => {
    try {
      const target = await loadChatMessage(conversationId, messageId);
      if (!target) {
        Alert.alert('Không tìm thấy tin nhắn', 'Tin nhắn gốc không còn tồn tại.');
        return;
      }
      await openSearchResult(target);
    } catch (error) {
      Alert.alert('Không thể mở tin nhắn', getErrorMessage(error));
    }
  };

  const reactToSelectedMessage = async (emoji: string) => {
    if (!selectedMessage || !currentUid) {
      return;
    }
    try {
      await setChatMessageReaction(conversationId, selectedMessage, currentUid, emoji);
      setSelectedMessage(null);
    } catch (error) {
      Alert.alert('Không thả được cảm xúc', getErrorMessage(error));
    }
  };

  const recallSelectedMessage = async () => {
    if (!selectedMessage || !currentUid) {
      return;
    }
    const message = selectedMessage;
    setSelectedMessage(null);
    try {
      await recallChatMessage(conversationId, message.id, currentUid);
    } catch (error) {
      Alert.alert('Không thu hồi được', getErrorMessage(error));
    }
  };

  const loadOlderMessages = async () => {
    if (loadingOlderRef.current || !hasOlderMessages || messages.length === 0) {
      return;
    }
    loadingOlderRef.current = true;
    setIsLoadingOlder(true);
    try {
      const older = await loadOlderChatMessages(conversationId, messages[0]);
      older.forEach(message => {
        if (olderMessageUnsubsRef.current.has(message.id)) {
          return;
        }
        olderMessageUnsubsRef.current.set(message.id, subscribeToChatMessage(
          conversationId,
          message.id,
          updatedMessage => setMessages(current => mergeMessages(current, [updatedMessage])),
          error => setErrorMessage(error.message),
        ));
      });
      setMessages(current => mergeMessages(older, current));
      setHasOlderMessages(older.length === 20);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      loadingOlderRef.current = false;
      setIsLoadingOlder(false);
    }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    if (item.type === 'system') {
      return (
        <View style={styles.systemMessageRow}>
          <Text style={styles.systemMessageText}>{item.text}</Text>
        </View>
      );
    }
    const isMine = item.senderId === currentUid;
    const readBy = isMine
      ? memberIds.filter(uid => uid !== currentUid && (readStatuses[uid] || 0) >= item.createdAt)
      : [];
    const isLastOwn = lastOwnMessage?.id === item.id;
    const sender = usersById.get(item.senderId);
    const senderName = sender?.fullName || item.senderName || 'Thành viên';
    const reactions = Object.entries(item.reactions ?? {}).reduce<Record<string, number>>(
      (counts, [, emoji]) => {
        counts[emoji] = (counts[emoji] || 0) + 1;
        return counts;
      },
      {},
    );

    return (
      <View style={[styles.messageRow, isMine ? styles.myMessageRow : styles.otherMessageRow]}>
        {!isMine && (
          sender?.avatar
            ? <Image source={{ uri: sender.avatar }} style={styles.messageAvatar} />
            : (
              <View style={[styles.messageAvatar, styles.avatarFallback]}>
                <Text style={styles.avatarInitial}>{senderName.charAt(0).toUpperCase()}</Text>
              </View>
            )
        )}
        <View style={styles.messageColumn}>
          {!isMine && isGroup && <Text style={styles.senderName}>{senderName}</Text>}
          <TouchableOpacity
            activeOpacity={0.9}
            onLongPress={() => handleMessageLongPress(item)}
            delayLongPress={350}
            style={[styles.bubble, isMine ? styles.myBubble : styles.otherBubble]}
          >
            {item.replyTo && (
              <TouchableOpacity
                style={[styles.replyQuote, isMine && styles.myReplyQuote]}
                onPress={() => openReplyTarget(item.replyTo!.id)}
                activeOpacity={0.75}
              >
                <Text style={[styles.replyQuoteName, isMine && styles.myReplyQuoteText]} numberOfLines={1}>
                  {item.replyTo.senderName}
                </Text>
                <Text style={[styles.replyQuoteText, isMine && styles.myReplyQuoteText]} numberOfLines={2}>
                  {item.replyTo.text}
                </Text>
              </TouchableOpacity>
            )}
            {item.recalled ? (
              <Text style={[styles.recalledText, isMine && styles.myMessageText]}>
                Tin nhắn đã được thu hồi
              </Text>
            ) : item.type === 'image' && item.imageUrl ? (
              <TouchableOpacity
                onPress={() => setFullImageUrl(item.imageUrl || null)}
                activeOpacity={0.9}
                accessibilityRole="button"
                accessibilityLabel="Xem ảnh toàn màn hình"
              >
                <Image source={{ uri: item.imageUrl }} style={styles.messageImage} />
              </TouchableOpacity>
            ) : item.type === 'location' ? (
              <TouchableOpacity
                style={styles.locationMessage}
                onPress={() => openLocation(item)}
                activeOpacity={0.75}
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
          </TouchableOpacity>
          {Object.keys(reactions).length > 0 && (
            <View style={[styles.reactionsRow, isMine && styles.myReactionsRow]}>
              {Object.entries(reactions).map(([emoji, count]) => (
                <Text key={emoji} style={styles.reactionChip}>{emoji}{count > 1 ? ` ${count}` : ''}</Text>
              ))}
            </View>
          )}
          {isMine && isLastOwn && (
            <Text style={styles.readReceipt}>
              {readBy.length > 0
                ? `Đã xem${isGroup ? ` · ${readBy.length}/${Math.max(1, memberIds.length - 1)}` : ''} · ${formatMessageTime(Math.max(...readBy.map(uid => readStatuses[uid])))}`
                : 'Đã gửi'}
            </Text>
          )}
        </View>
      </View>
    );
  };

  const renderPendingImage = () => {
    if (!pendingImage) {
      return null;
    }
    return (
      <View style={styles.pendingRow}>
        <Image source={{ uri: pendingImage.asset.uri }} style={styles.pendingImage} />
        {pendingImage.status === 'uploading' ? (
          <View style={styles.pendingOverlay}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : (
          <View style={styles.retryOverlay}>
            <Text style={styles.retryError} numberOfLines={2}>{pendingImage.error}</Text>
            <TouchableOpacity
              onPress={() => { uploadAndSendImage(pendingImage.asset, pendingImage.replyTo).catch(error => setErrorMessage(getErrorMessage(error))); }}
              style={styles.retryButton}
            >
              <Text style={styles.retryButtonText}>Thử lại</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const renderChatFooter = () => (
    <View>
      {renderPendingImage()}
    </View>
  );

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
        {peer?.avatar && !isGroup
          ? <Image source={{ uri: peer.avatar }} style={styles.headerAvatar} />
          : (
            <View style={[styles.headerAvatar, styles.avatarFallback]}>
              <Text style={styles.avatarInitial}>{isGroup ? '👥' : title.charAt(0).toUpperCase()}</Text>
            </View>
          )
        }
        <View style={styles.headerText}>
          <Text style={styles.headerName} numberOfLines={1}>{title}</Text>
          <Text style={[styles.headerStatus, peerStatus.state === 'online' && styles.onlineText]}>
            {headerStatus}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.headerAction}
          onPress={() => {
            setSearchText('');
            setSearchResults([]);
            setIsSearchVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Tìm kiếm tin nhắn"
        >
          <Ionicons name="search" size={21} color="#2563EB" />
        </TouchableOpacity>
        {isGroup && (
          <TouchableOpacity
            style={styles.headerAction}
            onPress={() => setIsGroupManagementVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="Quản lý nhóm"
          >
            <Ionicons name="people" size={22} color="#2563EB" />
          </TouchableOpacity>
        )}
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.chatContainer}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {errorMessage && (
          <Text style={styles.errorBanner}>{errorMessage}</Text>
        )}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={item => item.id}
          renderItem={renderMessage}
          contentContainerStyle={[
            styles.messageListContent,
            messages.length === 0 && styles.emptyMessageList,
          ]}
          maintainVisibleContentPosition={{ minIndexForVisible: 1 }}
          showsVerticalScrollIndicator={false}
          onContentSizeChange={() => {
            if (!initialScrollDoneRef.current && messages.length > 0) {
              listRef.current?.scrollToEnd({ animated: false });
              initialScrollDoneRef.current = true;
            } else if (forceScrollRef.current || isNearBottomRef.current) {
              listRef.current?.scrollToEnd({ animated: true });
              forceScrollRef.current = false;
            }
          }}
          onScroll={event => {
            const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
            isNearBottomRef.current =
              contentSize.height - layoutMeasurement.height - contentOffset.y < 100;
            if (contentOffset.y < 50) {
              loadOlderMessages().catch(error => setErrorMessage(getErrorMessage(error)));
            }
          }}
          scrollEventThrottle={100}
          ListHeaderComponent={isLoadingOlder
            ? <ActivityIndicator style={styles.loadOlderSpinner} color="#0084FF" />
            : undefined}
          ListFooterComponent={renderChatFooter}
          onScrollToIndexFailed={({ index }) => {
            setTimeout(() => listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 }), 150);
          }}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>
                {errorMessage ? 'Không tải được cuộc trò chuyện.' : `Bắt đầu trò chuyện với ${title}`}
              </Text>
            </View>
          )}
        />

        {typingUids.length > 0 && (
          <View style={styles.typingRow} accessibilityLiveRegion="polite">
            <View style={styles.typingBubble}>
              <Text style={styles.typingText}>Đang soạn tin</Text>
              <Text style={styles.typingDots}>•••</Text>
            </View>
          </View>
        )}
        {replyTo && (
          <View style={styles.replyComposer}>
            <View style={styles.replyComposerContent}>
              <Text style={styles.replyComposerName} numberOfLines={1}>
                Trả lời {replyTo.senderName}
              </Text>
              <Text style={styles.replyComposerText} numberOfLines={1}>{replyTo.text}</Text>
            </View>
            <TouchableOpacity onPress={() => setReplyTo(undefined)} accessibilityRole="button" accessibilityLabel="Bỏ trả lời">
              <Ionicons name="close-circle" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>
        )}
        <View style={styles.inputBar}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={showImageOptions}
            disabled={!isReady || Boolean(pendingImage)}
            accessibilityRole="button"
            accessibilityLabel="Chụp hoặc chọn ảnh"
          >
            <Ionicons name="camera" size={23} color="#2563EB" />
          </TouchableOpacity>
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
            onChangeText={handleTextChange}
            multiline
            editable={isReady && !isSending}
            returnKeyType="send"
          />
          <TouchableOpacity
            style={[styles.sendButton, (!inputText.trim() || !isReady || isSending) && styles.disabledButton]}
            onPress={() => { sendMessage('text', inputText.trim()).catch(error => Alert.alert('Không gửi được tin nhắn', getErrorMessage(error))); }}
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

      <Modal
        visible={fullImageUrl !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setFullImageUrl(null)}
      >
        <View style={styles.imageModal}>
          <TouchableOpacity
            style={styles.closeImageButton}
            onPress={() => setFullImageUrl(null)}
            accessibilityRole="button"
            accessibilityLabel="Đóng ảnh"
          >
            <Ionicons name="close" size={30} color="#FFFFFF" />
          </TouchableOpacity>
          {fullImageUrl && (
            <Image source={{ uri: fullImageUrl }} style={styles.fullImage} resizeMode="contain" />
          )}
        </View>
      </Modal>
      <Modal
        visible={isSearchVisible}
        animationType="slide"
        onRequestClose={() => setIsSearchVisible(false)}
      >
        <SafeAreaView style={styles.searchModal}>
          <View style={styles.searchHeader}>
            <TouchableOpacity onPress={() => setIsSearchVisible(false)} accessibilityRole="button">
              <Ionicons name="chevron-back" size={26} color="#0084FF" />
            </TouchableOpacity>
            <TextInput
              style={styles.searchInput}
              placeholder="Tìm trong cuộc trò chuyện"
              placeholderTextColor="#94A3B8"
              value={searchText}
              onChangeText={setSearchText}
              onSubmitEditing={() => handleSearch().catch(error => Alert.alert('Không thể tìm kiếm', getErrorMessage(error)))}
              returnKeyType="search"
              autoFocus
            />
            <TouchableOpacity
              onPress={() => handleSearch().catch(error => Alert.alert('Không thể tìm kiếm', getErrorMessage(error)))}
              disabled={!searchText.trim() || isSearching}
              accessibilityRole="button"
              accessibilityLabel="Tìm"
            >
              {isSearching
                ? <ActivityIndicator size="small" color="#0084FF" />
                : <Ionicons name="search" size={22} color="#0084FF" />
              }
            </TouchableOpacity>
          </View>
          <FlatList
            data={searchResults}
            keyExtractor={item => item.id}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <TouchableOpacity style={styles.searchResult} onPress={() => openSearchResult(item)}>
                <Text style={styles.searchResultText} numberOfLines={2}>
                  {item.recalled ? 'Tin nhắn đã được thu hồi' : item.type === 'image' ? '📷 Hình ảnh' : item.type === 'location' ? '📍 Vị trí' : item.text}
                </Text>
                <Text style={styles.searchResultTime}>{formatMessageTime(item.createdAt)}</Text>
              </TouchableOpacity>
            )}
            ListEmptyComponent={(
              <Text style={styles.searchEmpty}>
                {searchText.trim() ? 'Không tìm thấy tin nhắn phù hợp.' : 'Nhập từ khóa để tìm tin nhắn.'}
              </Text>
            )}
          />
        </SafeAreaView>
      </Modal>
      {conversation && currentUid && (
        <GroupManagementModal
          visible={isGroupManagementVisible}
          conversationId={conversationId}
          groupName={conversation.name || title}
          createdBy={conversation.createdBy}
          currentUid={currentUid}
          currentName={currentUser?.displayName || currentUser?.email || 'Bạn'}
          memberIds={memberIds}
          onClose={() => setIsGroupManagementVisible(false)}
          onLeave={() => {
            setIsGroupManagementVisible(false);
            navigation.goBack();
          }}
        />
      )}

      <Modal
        visible={selectedMessage !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedMessage(null)}
      >
        <View style={styles.actionModalBackdrop}>
          <TouchableOpacity
            style={styles.actionModalDismiss}
            activeOpacity={1}
            onPress={() => setSelectedMessage(null)}
          />
          <View style={styles.actionSheet}>
            <Text style={styles.actionSheetTitle}>Tùy chọn tin nhắn</Text>
            <View style={styles.reactionPicker}>
              {REACTIONS.map(emoji => (
                <TouchableOpacity
                  key={emoji}
                  style={styles.reactionButton}
                  onPress={() => { reactToSelectedMessage(emoji).catch(error => console.error(error)); }}
                  accessibilityRole="button"
                  accessibilityLabel={`Thả cảm xúc ${emoji}`}
                >
                  <Text style={styles.reactionButtonText}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              style={styles.actionSheetRow}
              onPress={() => {
                Clipboard.setString(selectedMessage?.text || selectedMessage?.imageUrl || '');
                setSelectedMessage(null);
              }}
            >
              <Text style={styles.actionSheetText}>Sao chép</Text>
            </TouchableOpacity>
            {selectedMessage && selectedMessage.type !== 'system' && (
              <TouchableOpacity
                style={styles.actionSheetRow}
                onPress={() => {
                  setReplyTo(createMessageReply(selectedMessage));
                  setSelectedMessage(null);
                }}
              >
                <Text style={styles.actionSheetText}>Trả lời</Text>
              </TouchableOpacity>
            )}
            {selectedMessage && selectedMessage.senderId === currentUid && !selectedMessage.recalled && (
              <TouchableOpacity
                style={styles.actionSheetRow}
                onPress={() => {
                  Alert.alert(
                    'Thu hồi tin nhắn?',
                    'Tin nhắn sẽ được đánh dấu đã thu hồi trên mọi thiết bị.',
                    [
                      { text: 'Hủy', style: 'cancel' },
                      {
                        text: 'Thu hồi',
                        style: 'destructive',
                        onPress: () => { recallSelectedMessage().catch(error => console.error(error)); },
                      },
                    ],
                  );
                }}
              >
                <Text style={styles.recallActionText}>Thu hồi</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.actionSheetRow}
              onPress={() => setSelectedMessage(null)}
            >
              <Text style={styles.actionSheetText}>Đóng</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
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
  headerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginLeft: 2,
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
  headerText: {
    flex: 1,
    marginLeft: 10,
  },
  headerAction: {
    width: 36,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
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
  errorBanner: {
    color: '#B91C1C',
    backgroundColor: '#FEF2F2',
    padding: 9,
    marginHorizontal: 10,
    marginTop: 8,
    borderRadius: 8,
    fontSize: 12,
  },
  messageListContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 28,
  },
  emptyMessageList: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  emptyState: {
    alignItems: 'center',
    padding: 20,
  },
  emptyText: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
  },
  systemMessageRow: {
    alignItems: 'center',
    marginVertical: 8,
  },
  systemMessageText: {
    color: '#64748B',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 6,
    fontSize: 12,
    textAlign: 'center',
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
  messageColumn: {
    maxWidth: '84%',
  },
  senderName: {
    color: '#64748B',
    fontSize: 11,
    marginLeft: 8,
    marginBottom: 3,
  },
  typingRow: {
    alignSelf: 'flex-start',
    marginVertical: 5,
    marginLeft: 35,
  },
  typingBubble: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 17,
    borderBottomLeftRadius: 4,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  typingText: {
    color: '#64748B',
    fontSize: 12,
    marginRight: 7,
  },
  typingDots: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1,
  },
  bubble: {
    maxWidth: '100%',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  replyQuote: {
    borderLeftWidth: 3,
    borderLeftColor: '#2563EB',
    backgroundColor: 'rgba(15,23,42,0.06)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginBottom: 6,
  },
  myReplyQuote: {
    borderLeftColor: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  replyQuoteName: {
    color: '#2563EB',
    fontSize: 11,
    fontWeight: '700',
  },
  replyQuoteText: {
    color: '#334155',
    fontSize: 12,
  },
  myReplyQuoteText: {
    color: '#FFFFFF',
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
    color: '#0F172A',
    fontSize: 15,
    lineHeight: 20,
  },
  otherMessageText: {
    color: '#0F172A',
  },
  myMessageText: {
    color: '#FFFFFF',
  },
  recalledText: {
    color: '#64748B',
    fontSize: 14,
    fontStyle: 'italic',
  },
  timeText: {
    color: '#64748B',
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
  messageImage: {
    width: 220,
    height: 220,
    borderRadius: 12,
    backgroundColor: '#CBD5E1',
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
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 3,
  },
  myReactionsRow: {
    justifyContent: 'flex-end',
  },
  reactionChip: {
    color: '#334155',
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 3,
    fontSize: 12,
  },
  readReceipt: {
    alignSelf: 'flex-end',
    color: '#64748B',
    fontSize: 10,
    marginTop: 3,
  },
  loadOlderSpinner: {
    marginVertical: 10,
  },
  pendingRow: {
    alignSelf: 'flex-end',
    position: 'relative',
    marginVertical: 5,
    marginRight: 6,
  },
  pendingImage: {
    width: 160,
    height: 160,
    borderRadius: 14,
    backgroundColor: '#CBD5E1',
  },
  pendingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.45)',
    borderRadius: 14,
  },
  retryOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.78)',
    borderRadius: 14,
    padding: 8,
  },
  retryError: {
    color: '#FFFFFF',
    fontSize: 10,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 7,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  retryButtonText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '700',
  },
  inputBar: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
  },
  replyComposer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  replyComposerContent: {
    flex: 1,
  },
  replyComposerName: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '700',
  },
  replyComposerText: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  actionButton: {
    width: 34,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    maxHeight: 110,
    minHeight: 40,
    marginHorizontal: 5,
    paddingHorizontal: 14,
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
  imageModal: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  searchModal: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  searchHeader: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 15,
    paddingHorizontal: 10,
  },
  searchResult: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  searchResultText: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    marginRight: 10,
  },
  searchResultTime: {
    color: '#64748B',
    fontSize: 11,
  },
  searchEmpty: {
    color: '#64748B',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 32,
    paddingHorizontal: 20,
  },
  closeImageButton: {
    position: 'absolute',
    zIndex: 1,
    top: Platform.OS === 'ios' ? 50 : 20,
    right: 18,
    padding: 8,
  },
  fullImage: {
    width: '100%',
    height: '85%',
  },
  actionModalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15,23,42,0.35)',
  },
  actionModalDismiss: {
    flex: 1,
  },
  actionSheet: {
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 30 : 16,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  actionSheetTitle: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 12,
  },
  reactionPicker: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingBottom: 12,
  },
  reactionButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
  },
  reactionButtonText: {
    fontSize: 25,
  },
  actionSheetRow: {
    minHeight: 48,
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
  },
  actionSheetText: {
    color: '#0F172A',
    fontSize: 15,
    textAlign: 'center',
  },
  recallActionText: {
    color: '#DC2626',
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '600',
  },
});
