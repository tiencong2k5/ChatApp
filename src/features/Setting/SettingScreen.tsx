import { useEffect, useState } from "react";
import { ScrollView,TouchableOpacity, StatusBar, StyleSheet, Text,View , Image, Alert  } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../Context/AuthContext";
import { subscribeToUserProfile } from "../../services/firebase/users";
import type { RealtimeUser } from "../../types/realtimeUser.type";

function SettingScreen() {
    const { signOut, user } = useAuth();
    const [profile, setProfile] = useState<RealtimeUser | null>(null);

    useEffect(() => {
        if (!user?.uid) {
            setProfile(null);
            return;
        }

        return subscribeToUserProfile(
            user.uid,
            setProfile,
            error => Alert.alert('Không tải được hồ sơ', error.message),
        );
    }, [user?.uid]);

    const handleLogout = () => {
        signOut();
    }
    const fullName = profile?.fullName || user?.displayName || user?.email?.split("@")[0] || "Người dùng";
    const avatar = profile?.avatar;

    return ( 
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" />
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Cài đặt</Text>
            </View>
            <ScrollView contentContainerStyle={styles.scrollContent}>
                {/* Phần thông tin tài khoản người dùng */}
                <View style={styles.profileSection}>
                    {avatar
                        ? <Image source={{ uri: avatar }} style={styles.avatar} />
                        : (
                            <View style={[styles.avatar, styles.avatarFallback]}>
                                <Text style={styles.avatarInitial}>{fullName.charAt(0).toUpperCase()}</Text>
                            </View>
                        )
                    }
                    <View style={styles.profileInfo}>
                        <Text style={styles.userName}>{fullName}</Text>
                        <Text style={styles.userEmail}>{profile?.email || user?.email || ""}</Text>
                    </View>
                </View>

                {/* Nhóm cài đặt ứng dụng */}

                {/* Nhóm hỗ trợ & thông tin */}

                {/* Nút Đăng xuất */}
                <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
                    <Text style={styles.logoutButtonText}>Đăng xuất</Text>
                </TouchableOpacity>

            </ScrollView>
        </SafeAreaView>
     );
}

const styles = StyleSheet.create({
    container : {
        flex: 1,
        backgroundColor: '#F8FAFC',
    },
    header : {
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    headerTitle : {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#0F172A',
    },
    scrollContent : {
        padding: 16,
        paddingBottom: 40,
    },
    /* Thông tin tài khoản người dùng  */
    profileSection : {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        padding: 16,
        borderRadius: 16,
        marginBottom: 24,
        shadowColor: '#64748B',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    avatar : {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#E2E8F0',
        marginRight: 16,
    },
    avatarFallback: {
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#E0E7FF",
    },
    avatarInitial: {
        color: "#4338CA",
        fontSize: 22,
        fontWeight: "700",
    },
    profileInfo : {
        flex: 1,
        justifyContent: 'center',
    },
    userName : {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#1E293B',
        marginBottom: 4,
    },
    userEmail : {
        fontSize: 14,
        color: '#64748B',
    },
    /* Nút đăng xuất */
    logoutButton : {
        height: 50,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FCA5A5',
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 8,
    },
    logoutButtonText : {
        color: '#EF4444',
        fontSize: 16,
        fontWeight: 'bold',
    },
})

export default SettingScreen;