# AppChat

Ứng dụng nhắn tin realtime xây dựng bằng **React Native CLI**, React Navigation và Firebase JavaScript SDK. Dự án không dùng Expo hoặc React Native Firebase.

## Tính năng

- Đăng ký, đăng nhập và đăng xuất với Firebase Authentication (Email/Password).
- Danh bạ và trạng thái online/offline realtime.
- Chat 1-1 và chat nhóm: tin nhắn, trạng thái đang soạn/đã xem, thu hồi, cảm xúc, trả lời và tìm kiếm.
- Chia sẻ vị trí và ảnh. Ảnh được tải lên Cloudinary.
- Danh sách cuộc trò chuyện, tin chưa đọc và thông báo Firebase.
- Hồ sơ cá nhân với tên và ảnh đại diện.

## Yêu cầu môi trường

- Node.js `>= 22.11.0` và npm.
- Android Studio, Android SDK, NDK `27.1.12297006`, Java JDK 21, cùng Android Emulator hoặc thiết bị Android.
- iOS: macOS, Xcode và CocoaPods.

## Cài đặt và chạy Android

Mở PowerShell tại thư mục gốc dự án:

```powershell
npm.cmd install
```

Mở **Terminal 1** để chạy Metro:

```powershell
npm.cmd start -- --reset-cache
```

Khởi động Android Emulator hoặc kết nối thiết bị Android đã bật USB debugging. Mở **Terminal 2** tại thư mục gốc rồi chạy:

```powershell
npm.cmd run android
```

Chỉ chạy một Metro server cho dự án. Trên Windows, dùng `npm.cmd` nếu PowerShell chặn chạy file `npm.ps1`.

### Chạy iOS (macOS)

```bash
npm install
cd ios
pod install
cd ..
npm run ios
```

Sau khi ứng dụng mở, đăng ký tài khoản trong app. Để thử chat trực tiếp, đăng ký ít nhất hai tài khoản và chọn người còn lại trong Danh bạ.

## Cấu hình Firebase

Ứng dụng kết nối Firebase JavaScript SDK qua [`firebaseConfig.ts`](./src/services/firebase/firebaseConfig.ts). Cấu hình trong repository hiện trỏ tới Firebase project đã thiết lập cho ứng dụng. Khi dùng project Firebase khác, thay các giá trị `firebaseConfig` bằng cấu hình Web của project đó, bao gồm URL Realtime Database chính xác.

### Authentication

1. Mở Firebase Console và chọn project.
2. Vào **Authentication → Sign-in method**.
3. Bật phương thức **Email/Password**.

Đăng ký trong ứng dụng sẽ tạo tài khoản Firebase Auth và ghi hồ sơ người dùng vào `users/{uid}`. Mật khẩu cần tối thiểu 6 ký tự.

### Realtime Database và Security Rules

1. Tạo Realtime Database trong Firebase Console. Chọn vị trí phù hợp với `databaseURL` trong `firebaseConfig.ts`.
2. Mở **Realtime Database → Rules**.
3. Sao chép toàn bộ nội dung của [`database.rules.json`](./database.rules.json) vào tab Rules rồi nhấn **Publish**.
4. Kiểm tra kỹ project đang chọn trước khi publish. Rules trong repository không được tự động triển khai lên Firebase.

Không bật quyền đọc/ghi toàn cục hoặc để database ở test mode. Rules giới hạn việc đọc cuộc trò chuyện cho thành viên và ghi dữ liệu theo tài khoản/người gửi. Nếu xuất hiện lỗi `Permission denied`, kiểm tra đăng nhập, project/database URL và rules đã publish chưa.

Các nhánh dữ liệu được sử dụng gồm `users`, `conversations`, `messages`, `userChats`, `typing`, `readStatus`, `activeConversations` và `notifications`.

Firebase Web API key trong ứng dụng là giá trị nhận diện project, không phải service-account secret. Tuy vậy, quyền truy cập dữ liệu phải được kiểm soát bằng Security Rules. **Không đưa service account, private key hoặc API secret vào ứng dụng.**

## Cấu hình Cloudinary

Gửi ảnh dùng Cloudinary unsigned upload preset. Không cần bật Firebase Storage.

1. Lấy **Cloud name** trong Cloudinary Dashboard.
2. Vào **Settings → Upload → Upload presets**, tạo preset và bật **Unsigned**.
3. Cập nhật [`cloudinary.ts`](./src/config/cloudinary.ts):

```ts
export const cloudinaryConfig = {
  cloudName: 'YOUR_CLOUD_NAME',
  uploadPreset: 'YOUR_UNSIGNED_UPLOAD_PRESET',
};
```

Thay hai giá trị mẫu bằng cloud name và tên preset của bạn. Dự án hiện có cấu hình Cloudinary được đặt sẵn; chỉ thay đổi khi bạn sử dụng account/preset khác. Giới hạn các tùy chọn upload của preset theo nhu cầu và không lưu API Secret trong source code. Ứng dụng giới hạn kích thước ảnh khi chọn, tải ảnh lên Cloudinary và chỉ lưu URL ảnh vào Realtime Database.

Nếu vừa thay cấu hình mà vẫn thấy lỗi cũ, dừng Metro, khởi động lại với `--reset-cache`, rồi reload/rebuild ứng dụng.

## Quyền thiết bị

- Vị trí: ứng dụng hỏi quyền khi người dùng gửi vị trí hiện tại.
- Camera: ứng dụng hỏi quyền khi chụp ảnh; cũng có thể chọn ảnh từ thư viện.
- Thông báo cục bộ: cần cấp quyền thông báo khi hệ điều hành yêu cầu.

Listener Firebase hiện có thể hiển thị thông báo cục bộ khi ứng dụng còn tiến trình chạy nền. Đây không phải push notification đảm bảo hoạt động sau khi hệ điều hành dừng ứng dụng.

## Kiểm tra dự án

```powershell
npx.cmd tsc --noEmit
npm.cmd test -- --runInBand
npm.cmd run lint
```

## Xử lý sự cố

### Metro trả HTTP 500 hoặc không tải được JavaScript bundle

1. Dừng các Metro server cũ bằng `Ctrl+C`; không chạy nhiều Metro cho cùng dự án.
2. Khởi động Metro sạch:

   ```powershell
   npm.cmd start -- --reset-cache
   ```

3. Reload app hoặc chạy lại `npm.cmd run android`.

[`metro.config.js`](./metro.config.js) giới hạn Metro ở 2 worker để giảm sử dụng bộ nhớ. Đọc log trong terminal Metro để phân biệt lỗi bundle/module với lỗi Firebase.

### Không thể gửi ảnh

- Xác nhận `cloudName` đúng và upload preset tồn tại, thuộc đúng Cloudinary account, đồng thời bật **Unsigned**.
- Kiểm tra kết nối mạng và thông báo lỗi Cloudinary trong ứng dụng.
- Nếu đã sửa cấu hình, khởi động lại Metro và làm mới bundle.

### Firebase `Permission denied`

- Kiểm tra người dùng đã đăng nhập và Firebase config trỏ đúng project.
- Kiểm tra Realtime Database URL và nội dung rules đã publish.
- Xác nhận profile có trong `users/{uid}` và user là thành viên của conversation.
