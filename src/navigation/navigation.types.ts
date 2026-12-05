import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type ChatStackParamList = {
  ChatHome: undefined;
  ChatDetailScreen: {
    conversationId: string;
    receiverId: string;
    userName: string;
    avatar: string | null;
  };
};

export type MainTabsParamList = {
  Chats: NavigatorScreenParams<ChatStackParamList> | undefined;
  People: undefined;
  Notification: undefined;
  Setting: undefined;
};
