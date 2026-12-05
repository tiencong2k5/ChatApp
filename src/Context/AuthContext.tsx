import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import {
    createUserWithEmailAndPassword,
    deleteUser,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut as firebaseSignOut,
    updateProfile,
} from 'firebase/auth';
import type { FirebaseError } from 'firebase/app';
import type { User } from 'firebase/auth';
import { Alert } from 'react-native';
import { ref, set } from 'firebase/database';
import { auth, database } from '../services/firebase/firebaseConfig';
import { setUserPresence, subscribeToOwnPresence } from '../services/firebase/presence';

interface AuthContextType {
    isAuthenticated: boolean;
    user: User | null;
    isLoading: boolean;
    signIn: (email: string, password: string) => Promise<void>;
    signUp: (fullName: string, email: string, password: string) => Promise<void>;
    signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const getAuthErrorMessage = (error: unknown, action: 'login' | 'register'): string => {
    if (!(error && typeof error === 'object' && 'code' in error)) {
        return 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.';
    }

    const code = (error as FirebaseError).code;
    if (code === 'auth/network-request-failed') {
        return 'Không thể kết nối. Vui lòng kiểm tra mạng và thử lại.';
    }

    if (action === 'login') {
        if (code === 'auth/invalid-credential' || code === 'auth/user-not-found' || code === 'auth/wrong-password') {
            return 'Email hoặc mật khẩu không chính xác.';
        }
        if (code === 'auth/user-disabled') {
            return 'Tài khoản này đã bị vô hiệu hóa.';
        }
    } else {
        if (code === 'auth/email-already-in-use') {
            return 'Email này đã được đăng ký.';
        }
        if (code === 'auth/invalid-email') {
            return 'Địa chỉ email không hợp lệ.';
        }
        if (code === 'auth/weak-password') {
            return 'Mật khẩu cần có ít nhất 6 ký tự.';
        }
    }

    return error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.';
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [isLoading, setIsLoading] = useState(true);
    const [user, setUser] = useState<User | null>(null);

    useEffect(() => onAuthStateChanged(
        auth,
        currentUser => {
            setUser(currentUser);
            setIsLoading(false);
        },
        error => {
            setIsLoading(false);
            Alert.alert('Lỗi xác thực', error.message);
        },
    ), []);

    const currentUid = user?.uid;
    useEffect(() => {
        if (!currentUid) {
            return;
        }

        return subscribeToOwnPresence(currentUid, error => {
            console.error('Could not update Firebase presence.', error);
        });
    }, [currentUid]);

    const signIn = async (email: string, password: string) => {
        try {
            await signInWithEmailAndPassword(auth, email.trim(), password);
        } catch (error) {
            Alert.alert('Đăng nhập thất bại', getAuthErrorMessage(error, 'login'));
        }
    };

    const signUp = async (fullName: string, email: string, password: string) => {
        let createdUser: User | null = null;

        try {
            const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
            createdUser = credential.user;

            const now = Date.now();
            await updateProfile(createdUser, { displayName: fullName.trim() });
            await set(ref(database, `users/${createdUser.uid}`), {
                uid: createdUser.uid,
                fullName: fullName.trim(),
                email: email.trim(),
                avatar: '',
                createdAt: now,
                status: {
                    state: 'online',
                    lastChanged: now,
                },
            });
        } catch (error) {
            if (createdUser) {
                try {
                    await deleteUser(createdUser);
                } catch (cleanupError) {
                    Alert.alert(
                        'Không thể hoàn tất đăng ký',
                        `${getAuthErrorMessage(error, 'register')} Tài khoản Auth đã được tạo nhưng chưa thể hoàn tác: ${getAuthErrorMessage(cleanupError, 'register')}`,
                    );
                    return;
                }
            }

            Alert.alert('Đăng ký thất bại', getAuthErrorMessage(error, 'register'));
        }
    };

    const signOut = async () => {
        try {
            if (auth.currentUser) {
                try {
                    await setUserPresence(auth.currentUser.uid, 'offline');
                } catch (error) {
                    Alert.alert(
                        'Không cập nhật được trạng thái',
                        `Đang đăng xuất nhưng không thể đặt trạng thái offline: ${getAuthErrorMessage(error, 'login')}`,
                    );
                }
            }
            await firebaseSignOut(auth);
        } catch (error) {
            Alert.alert('Đăng xuất thất bại', getAuthErrorMessage(error, 'login'));
        }
    };

    return (
        <AuthContext.Provider
            value={{ isLoading, signIn, signUp, signOut, user, isAuthenticated: user !== null }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used inside AuthProvider');
    }
    return context;
};
