export interface RealtimeUser {
  uid: string;
  fullName: string;
  email: string;
  avatar: string;
  createdAt: number;
  status: {
    state: 'online' | 'offline';
    lastChanged: number | null;
  };
}
