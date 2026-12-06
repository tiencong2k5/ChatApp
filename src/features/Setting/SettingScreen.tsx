import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  PermissionsAndroid,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import type { Asset } from 'react-native-image-picker';
import { useAuth } from '../../Context/AuthContext';
import { subscribeToUserProfile } from '../../services/firebase/users';
import { updateUserProfile } from '../../services/firebase/userProfile';
import { uploadChatImage } from '../../services/firebase/uploadService';
import type { RealtimeUser } from '../../types/realtimeUser.type';

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Đã xảy ra lỗi không xác định.';

function SettingScreen() {
  const { signOut, user } = useAuth();
  const [profile, setProfile] = useState<RealtimeUser | null>(null);
  const [isEditorVisible, setIsEditorVisible] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [avatarInput, setAvatarInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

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

  const fullName = profile?.fullName || user?.displayName || user?.email?.split('@')[0] || 'Người dùng';
  const avatar = profile?.avatar || '';

  const openEditor = () => {
    setNameInput(fullName);
    setAvatarInput(avatar);
    setIsEditorVisible(true);
  };

  const pickAvatar = async (useCamera: boolean) => {
    if (useCamera && Platform.OS === 'android') {
      const permission = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA);
      if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
        Alert.alert('Chưa được cấp quyền', 'Bạn cần cho phép camera để chụp ảnh.');
        return;
      }
    }

    const response = useCamera
      ? await launchCamera({ mediaType: 'photo', maxWidth: 1024, maxHeight: 1024, quality: 0.8 })
      : await launchImageLibrary({ mediaType: 'photo', maxWidth: 1024, maxHeight: 1024, quality: 0.8 });
    if (response.didCancel) {
      return;
    }
    if (response.errorCode) {
      Alert.alert('Không chọn được ảnh', response.errorMessage || 'Vui lòng thử lại.');
      return;
    }
    const asset: Asset | undefined = response.assets?.[0];
    if (!asset?.uri) {
      return;
    }

    setIsUploadingAvatar(true);
    try {
      const url = await uploadChatImage(
        asset.uri,
        asset.fileName || undefined,
        asset.type || undefined,
      );
      setAvatarInput(url);
    } catch (error) {
      Alert.alert('Không tải được ảnh đại diện', getErrorMessage(error));
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const showAvatarOptions = () => {
    Alert.alert('Ảnh đại diện', 'Chọn ảnh từ camera hoặc thư viện.', [
      { text: 'Chụp ảnh', onPress: () => { pickAvatar(true).catch(error => Alert.alert('Camera lỗi', getErrorMessage(error))); } },
      { text: 'Chọn từ thư viện', onPress: () => { pickAvatar(false).catch(error => Alert.alert('Thư viện lỗi', getErrorMessage(error))); } },
      { text: 'Hủy', style: 'cancel' },
    ]);
  };

  const saveProfile = async () => {
    if (!user?.uid || isSaving || isUploadingAvatar) {
      return;
    }
    setIsSaving(true);
    try {
      await updateUserProfile(user.uid, nameInput, avatarInput);
      setIsEditorVisible(false);
    } catch (error) {
      Alert.alert('Không cập nhật được hồ sơ', getErrorMessage(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = () => {
    signOut().catch(error => Alert.alert('Không thể đăng xuất', getErrorMessage(error)));
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Cài đặt</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scrollContent}>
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
            <Text style={styles.userEmail}>{profile?.email || user?.email || ''}</Text>
          </View>
          <TouchableOpacity
            style={styles.editButton}
            onPress={openEditor}
            accessibilityRole="button"
            accessibilityLabel="Chỉnh sửa hồ sơ"
          >
            <Ionicons name="pencil" size={18} color="#2563EB" />
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
          <Text style={styles.logoutButtonText}>Đăng xuất</Text>
        </TouchableOpacity>
      </ScrollView>

      <Modal
        visible={isEditorVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsEditorVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.editorCard}>
            <Text style={styles.editorTitle}>Chỉnh sửa hồ sơ</Text>
            <TouchableOpacity
              style={styles.avatarPicker}
              onPress={showAvatarOptions}
              disabled={isUploadingAvatar}
              accessibilityRole="button"
              accessibilityLabel="Đổi ảnh đại diện"
            >
              {avatarInput
                ? <Image source={{ uri: avatarInput }} style={styles.editorAvatar} />
                : (
                  <View style={[styles.editorAvatar, styles.avatarFallback]}>
                    <Text style={styles.avatarInitial}>{nameInput.charAt(0).toUpperCase()}</Text>
                  </View>
                )
              }
              <View style={styles.cameraBadge}>
                {isUploadingAvatar
                  ? <ActivityIndicator size="small" color="#FFFFFF" />
                  : <Ionicons name="camera" size={16} color="#FFFFFF" />
                }
              </View>
            </TouchableOpacity>
            <Text style={styles.fieldLabel}>Họ và tên</Text>
            <TextInput
              style={styles.nameInput}
              value={nameInput}
              onChangeText={setNameInput}
              placeholder="Nhập họ tên"
              maxLength={60}
              autoCapitalize="words"
            />
            <View style={styles.editorActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setIsEditorVisible(false)}
                disabled={isSaving}
              >
                <Text style={styles.cancelButtonText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveButton, (isSaving || isUploadingAvatar || !nameInput.trim()) && styles.disabledButton]}
                onPress={() => { saveProfile().catch(error => Alert.alert('Không cập nhật được hồ sơ', getErrorMessage(error))); }}
                disabled={isSaving || isUploadingAvatar || !nameInput.trim()}
              >
                {isSaving
                  ? <ActivityIndicator size="small" color="#FFFFFF" />
                  : <Text style={styles.saveButtonText}>Lưu</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  profileSection: {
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
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E2E8F0',
    marginRight: 16,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E0E7FF',
  },
  avatarInitial: {
    color: '#4338CA',
    fontSize: 22,
    fontWeight: '700',
  },
  profileInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  userName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1E293B',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 14,
    color: '#64748B',
  },
  editButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    backgroundColor: '#EFF6FF',
  },
  logoutButton: {
    height: 50,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  logoutButtonText: {
    color: '#EF4444',
    fontSize: 16,
    fontWeight: 'bold',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    backgroundColor: 'rgba(15,23,42,0.4)',
  },
  editorCard: {
    alignItems: 'stretch',
    padding: 20,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  editorTitle: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 18,
  },
  avatarPicker: {
    alignSelf: 'center',
    position: 'relative',
    marginBottom: 18,
  },
  editorAvatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#E2E8F0',
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15,
    backgroundColor: '#2563EB',
  },
  fieldLabel: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  nameInput: {
    height: 46,
    paddingHorizontal: 12,
    borderColor: '#CBD5E1',
    borderWidth: 1,
    borderRadius: 9,
    color: '#0F172A',
  },
  editorActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 20,
  },
  cancelButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginRight: 8,
  },
  cancelButtonText: {
    color: '#475569',
    fontWeight: '600',
  },
  saveButton: {
    minWidth: 78,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    backgroundColor: '#2563EB',
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.55,
  },
});

export default SettingScreen;
