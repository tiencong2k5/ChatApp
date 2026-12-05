STT
Bảng
Chức năng
1
users
Lưu thông tin tài khoản
2
conversations
Lưu thông tin cuộc trò chuyện
3
conversation_members
Quản lý thành viên của mỗi cuộc trò chuyện
4
messages
Lưu nội dung tin nhắn
5
message_attachments
Lưu thông tin tệp đính kèm
6
message_receipts
Theo dõi trạng thái tin nhắn theo từng người nhận
7
message_reactions
Lưu cảm xúc của người dùng đối với tin nhắn
8
user_blocks
Quản lý quan hệ chặn người dùng

Sơ đồ quan hệ giữa các bảng (ERD)
users
Người dùng
PK: id
1 — N
conversation_members
Bảng trung gian thành viên
PK: id · FK: user_id, conversation_id
N — 1
conversations
Cuộc trò chuyện
PK: id
1 — N
messages
Tin nhắn
PK: id · FK: conversation_id, sender_id
message_attachments
Tệp đính kèm
message_receipts
Đã nhận / đã đọc
message_reactions
Cảm xúc
user_blocks
Chặn người dùng
Sơ đồ khái quát các nhóm dữ liệu. Hai bảng message_reactions và user_blocks liên kết với users và các bảng tương ứng theo khóa ngoại.
Các quan hệ quan trọng nhất:
users — conversations: quan hệ nhiều-nhiều thông qua conversation_members.
conversations — messages: một cuộc trò chuyện có nhiều tin nhắn.
messages — message_attachments: một tin nhắn có thể có nhiều tệp.
messages — message_receipts: một tin nhắn có trạng thái riêng cho từng người nhận.
users — message_reactions: một người dùng có thể thả cảm xúc vào nhiều tin nhắn.

4. Phân tích chi tiết từng bảng
4.1. Bảng users — Người dùng
Mục đích: lưu trữ thông tin tài khoản và hồ sơ của mỗi người dùng.
Trường
Kiểu dữ liệu gợi ý
Ý nghĩa
id
UUID
Khóa chính
username
VARCHAR(50)
Tên người dùng duy nhất
email
VARCHAR(255)
Email đăng nhập
password_hash
VARCHAR(255)
Mật khẩu đã băm
display_name
VARCHAR(100)
Tên hiển thị
avatar_url
TEXT
Đường dẫn ảnh đại diện
bio
TEXT
Giới thiệu bản thân
status
VARCHAR(20)
Trạng thái tài khoản
last_seen_at
TIMESTAMPTZ
Thời điểm hoạt động gần nhất
created_at
TIMESTAMPTZ
Thời điểm tạo tài khoản
updated_at
TIMESTAMPTZ
Thời điểm cập nhật

Giải thích thiết kế:
id: nên sử dụng UUID hoặc một mã định danh ổn định để tham chiếu người dùng từ nhiều bảng.
username: nên có ràng buộc UNIQUE nếu ứng dụng yêu cầu tên đăng nhập không trùng.
email: có thể cho phép NULL nếu đăng ký bằng số điện thoại hoặc phương thức khác; nếu sử dụng làm tài khoản đăng nhập thì cần có quy tắc duy nhất.
password_hash: tuyệt đối không lưu mật khẩu nguyên văn. Nên dùng thuật toán băm mật khẩu chuyên dụng như Argon2id.
last_seen_at: chỉ cho biết thời điểm hoạt động gần nhất, không nhất thiết thể hiện trạng thái online theo thời gian thực.
Lưu ý: trạng thái online thường được quản lý bởi Redis, WebSocket hoặc cơ chế heartbeat thay vì liên tục cập nhật cơ sở dữ liệu quan hệ.
4.2. Bảng conversations — Cuộc trò chuyện
Mục đích: đại diện cho một phòng chat, có thể là chat cá nhân hoặc chat nhóm.
Trường
Kiểu dữ liệu
Ý nghĩa
id
UUID
Khóa chính
type
VARCHAR(20)
direct hoặc group
name
VARCHAR(100)
Tên nhóm
avatar_url
TEXT
Ảnh đại diện nhóm
created_by
UUID
Người tạo cuộc trò chuyện
created_at
TIMESTAMPTZ
Thời điểm tạo
updated_at
TIMESTAMPTZ
Thời điểm cập nhật

Vì sao chat cá nhân và chat nhóm nên dùng chung một bảng?
Bởi vì cả hai đều có những đặc điểm chung:
Có danh sách thành viên.
Có lịch sử tin nhắn.
Có thể nhận thông báo.
Có thể lưu thời điểm hoạt động gần nhất.
Điểm khác biệt nằm ở trường type.
Ví dụ dữ liệu:
id
type
name
conv-001
direct
NULL
conv-002
group
Nhóm học React Native
conv-003
group
Dự án Chat App

Với chat cá nhân, tên hiển thị có thể được tạo từ hồ sơ của người còn lại. Không nhất thiết phải lưu tên của cả hai người vào bảng conversations.
Một lưu ý quan trọng: nếu yêu cầu mỗi cặp người dùng chỉ có một cuộc trò chuyện riêng, cần bảo đảm điều đó ở tầng dữ liệu hoặc tầng nghiệp vụ. Chỉ thêm type = 'direct' không thể ngăn hai phòng chat trùng cặp người dùng.
4.3. Bảng conversation_members — Thành viên cuộc trò chuyện
Đây là một trong những bảng quan trọng nhất của hệ thống.
Một người dùng có thể tham gia nhiều cuộc trò chuyện, và một cuộc trò chuyện có thể chứa nhiều người dùng. Vì vậy, đây là quan hệ nhiều-nhiều.
Trường
Kiểu dữ liệu
Ý nghĩa
id
UUID
Khóa chính
conversation_id
UUID
Cuộc trò chuyện
user_id
UUID
Người dùng
role
VARCHAR(20)
Vai trò trong phòng
joined_at
TIMESTAMPTZ
Thời điểm tham gia
left_at
TIMESTAMPTZ
Thời điểm rời nhóm
last_read_message_id
UUID
Tin nhắn cuối đã đọc
is_muted
BOOLEAN
Có tắt thông báo không
is_pinned
BOOLEAN
Có ghim cuộc trò chuyện không

Ví dụ:
conversation_id
user_id
role
conv-002
user-001
owner
conv-002
user-002
member
conv-002
user-003
member
conv-003
user-001
admin
conv-003
user-003
member

Từ dữ liệu này, ta biết:
user-001 tham gia hai cuộc trò chuyện.
conv-002 có ba thành viên.
user-001 có vai trò chủ nhóm trong conv-002.
Tại sao không lưu user_id trực tiếp trong conversations?
Bởi vì một cuộc trò chuyện nhóm có nhiều người dùng. Nếu lưu nhiều ID trong một cột hoặc tạo các cột user1_id, user2_id, user3_id, cấu trúc sẽ khó mở rộng và truy vấn.
conversation_members giải quyết vấn đề này theo nguyên tắc chuẩn hóa dữ liệu.
Ngoài ra, các trường như is_muted và is_pinned là thuộc tính riêng của từng người dùng trong từng cuộc trò chuyện, vì vậy đặt chúng ở bảng thành viên là hợp lý. Nếu cho phép ẩn cuộc trò chuyện riêng tư mà không ảnh hưởng người khác, có thể bổ sung archived_at hoặc hidden_at tại đây.
4.4. Bảng messages — Tin nhắn
Đây là bảng trung tâm lưu trữ nội dung của ứng dụng.
Trường
Kiểu dữ liệu
Ý nghĩa
id
UUID
Khóa chính
conversation_id
UUID
Cuộc trò chuyện chứa tin nhắn
sender_id
UUID
Người gửi
content
TEXT
Nội dung văn bản
message_type
VARCHAR(20)
Loại tin nhắn
reply_to_message_id
UUID
Tin nhắn được trả lời
created_at
TIMESTAMPTZ
Thời điểm gửi
edited_at
TIMESTAMPTZ
Thời điểm chỉnh sửa
deleted_at
TIMESTAMPTZ
Thời điểm thu hồi hoặc xóa

Một số loại tin nhắn thường gặp:
message_type
Ý nghĩa
text
Tin nhắn văn bản
image
Tin nhắn có ảnh
video
Tin nhắn có video
file
Tin nhắn có tệp
system
Thông báo hệ thống
audio
Tin nhắn âm thanh

Với tin nhắn có tệp đính kèm, content có thể để NULL nếu tin nhắn chỉ chứa ảnh hoặc tệp. Tùy thiết kế, có thể cho phép tin nhắn chứa cả văn bản và tệp.
Vì sao cần reply_to_message_id?
Để biểu diễn chức năng trả lời một tin nhắn cụ thể. Đây là khóa ngoại tự tham chiếu đến messages.id.
Ví dụ:
id
content
reply_to_message_id
msg-001
Mọi người đã làm xong bài tập chưa?
NULL
msg-002
Mình làm xong rồi.
msg-001

Tin nhắn thứ hai là câu trả lời cho tin nhắn thứ nhất.
Xử lý xóa tin nhắn
Không nhất thiết phải xóa dữ liệu vật lý ngay lập tức. Có thể sử dụng deleted_at để đánh dấu tin nhắn đã bị xóa hoặc thu hồi.
Tuy nhiên, cần phân biệt:
Xóa tin nhắn với mọi người.
Ẩn tin nhắn chỉ ở phía người dùng hiện tại.
Xóa toàn bộ dữ liệu theo chính sách lưu trữ.
Nếu ứng dụng cho phép xóa riêng ở phía người dùng, nên thiết kế thêm bảng message_user_states hoặc bảng tương đương thay vì dùng chung deleted_at.
4.5. Bảng message_attachments — Tệp đính kèm
Mục đích: lưu thông tin về ảnh, video, âm thanh hoặc tệp được gửi trong tin nhắn.
Trường
Kiểu dữ liệu
Ý nghĩa
id
UUID
Khóa chính
message_id
UUID
Tin nhắn chứa tệp
file_name
VARCHAR(255)
Tên tệp
storage_key
TEXT
Khóa hoặc đường dẫn lưu trữ
mime_type
VARCHAR(100)
Loại tệp
file_size
BIGINT
Dung lượng tính bằng byte
created_at
TIMESTAMPTZ
Thời điểm tải lên

Ví dụ:
message_id
file_name
mime_type
file_size
msg-101
photo.jpg
image/jpeg
250000
msg-101
document.pdf
application/pdf
1200000

Một tin nhắn có thể có nhiều tệp đính kèm.
Tại sao không lưu trực tiếp dữ liệu ảnh vào bảng messages?
Với hệ thống thông thường, nên lưu tệp ở object storage hoặc dịch vụ lưu trữ phù hợp; cơ sở dữ liệu chỉ lưu metadata và khóa tham chiếu.
Ví dụ:
Ảnh và video: lưu trên object storage.
Cơ sở dữ liệu: lưu storage_key, dung lượng và MIME type.
Backend: kiểm tra quyền truy cập trước khi cấp URL tải xuống.
Không nên chỉ dựa vào một URL công khai để bảo vệ tệp riêng tư.
4.6. Bảng message_receipts — Trạng thái đã nhận và đã đọc
Trong ứng dụng chat, trạng thái của một tin nhắn có thể khác nhau giữa những người nhận.
Ví dụ, trong nhóm 5 người, một tin nhắn có thể đã được 4 người đọc nhưng vẫn chưa được người còn lại đọc.
Trường
Kiểu dữ liệu
Ý nghĩa
id
UUID
Khóa chính
message_id
UUID
Tin nhắn
user_id
UUID
Người nhận
delivered_at
TIMESTAMPTZ
Thời điểm được phân phối
read_at
TIMESTAMPTZ
Thời điểm được đọc

Ví dụ:
message_id
user_id
delivered_at
read_at
msg-201
user-002
Có
Có
msg-201
user-003
Có
Chưa
msg-201
user-004
Chưa
Chưa

Trong đó, read_at khác NULL nghĩa là hệ thống đã ghi nhận tin nhắn được đọc.
Phân biệt các trạng thái:
Đã gửi: máy chủ đã chấp nhận và lưu tin nhắn.
Đã nhận: tin nhắn đã được phân phối đến người nhận hoặc thiết bị theo định nghĩa của ứng dụng.
Đã đọc: hệ thống đã ghi nhận sự kiện đọc.
Đây là ba sự kiện khác nhau, không nên gộp thành một trường is_read trên bảng messages.
Đối với chat cá nhân, một trường read_at có thể đủ nếu ứng dụng chỉ cần theo dõi người nhận duy nhất. Nhưng đối với chat nhóm, bảng riêng linh hoạt hơn.
4.7. Bảng message_reactions — Cảm xúc tin nhắn
Mục đích: cho phép người dùng thả các cảm xúc như 👍, ❤️, 😂 hoặc 😮.
Trường
Kiểu dữ liệu
Ý nghĩa
id
UUID
Khóa chính
message_id
UUID
Tin nhắn
user_id
UUID
Người thả cảm xúc
reaction
VARCHAR(20)
Emoji hoặc mã cảm xúc
created_at
TIMESTAMPTZ
Thời điểm thả

Ví dụ:
message_id
user_id
reaction
msg-301
user-002
❤️
msg-301
user-003
👍
msg-301
user-004
😂

Nên thêm ràng buộc UNIQUE(message_id, user_id) nếu mỗi người chỉ được có một cảm xúc cho mỗi tin nhắn. Nếu muốn hỗ trợ nhiều cảm xúc từ cùng một người, cần thay đổi ràng buộc tương ứng.
4.8. Bảng user_blocks — Chặn người dùng
Mục đích: quản lý việc một người dùng chặn một người dùng khác.
Trường
Kiểu dữ liệu
Ý nghĩa
id
UUID
Khóa chính
blocker_id
UUID
Người thực hiện chặn
blocked_id
UUID
Người bị chặn
created_at
TIMESTAMPTZ
Thời điểm chặn

Ví dụ:
blocker_id
blocked_id
user-001
user-004
user-002
user-003

Cần bảo đảm blocker_id khác blocked_id và một cặp người dùng không bị ghi trùng trong cùng một chiều chặn.
Lưu ý: chặn là quan hệ có hướng. Nếu A chặn B, không có nghĩa B tự động chặn A.
Backend cần kiểm tra quy tắc chặn khi gửi tin nhắn, gửi lời mời hoặc thực hiện các hành động liên quan. Chỉ lưu dữ liệu trong bảng mà không kiểm tra ở tầng nghiệp vụ sẽ không có tác dụng bảo vệ.

