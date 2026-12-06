import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type ChatStackParamList = {
  ChatHome: undefined;
  ChatDetailScreen: {
    conversationId: string;
    receiverId: string | null;
    userName: string;
    avatar: string | null;
    memberIds?: string[];
  };
  CreateGroup: undefined;
};

export type MainTabsParamList = {
  Chats: NavigatorScreenParams<ChatStackParamList> | undefined;
  People: undefined;
  Notification: undefined;
  Setting: undefined;
};
