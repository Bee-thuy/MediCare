# MediCare Admin Web

Web admin tĩnh dùng chung Firebase Authentication và Cloud Firestore với ứng dụng Android.

## Mở và chạy trong VS Code

1. Mở folder project `MediCare` bằng VS Code.
2. Mở Terminal tích hợp và chạy `python3 -m http.server 8080`.
3. Mở <http://localhost:8080> và đăng nhập bằng tài khoản Firebase có `users/{uid}.type = "ADMIN"` và `accountStatus = "ACTIVE"`.

Không cần tạo project thứ hai, cài framework hay tải `node_modules`. Trình duyệt cần kết nối Internet để lấy Firebase SDK dạng browser modules từ CDN.

## Kết nối Firebase Web

Trang hiện kết nối project Firebase `medicare-a4b4e` và dùng cấu hình client public của project. Trong Firebase Console, đăng ký ứng dụng Web (`</>`), sao chép `appId` Web vào `src/core/firebase.js` rồi thêm `localhost` và tên miền Hosting vào Authentication → Settings → Authorized domains. Không đưa service account key hay mật khẩu quản trị vào mã nguồn.

Firestore Rules của ứng dụng Android vẫn là lớp kiểm soát quyền đọc/ghi. Các thao tác quản trị chỉ chạy khi tài khoản đăng nhập có quyền `ADMIN`.

## Đưa lên Firebase Hosting

Trong Terminal ở thư mục project, cài Node.js LTS và Firebase CLI (`npm install -g firebase-tools`), đăng nhập bằng tài khoản Firebase của bạn, rồi chạy:

```sh
firebase login
firebase deploy --only hosting
```

`firebase.json` trỏ Hosting vào thư mục project hiện tại; `.firebaserc` chọn `medicare-a4b4e`.

## Cấu trúc mã

- `index.html`: vỏ ứng dụng, điều hướng, đăng nhập và khung modal.
- `src/main.js`: khởi tạo app, đăng nhập, chọn view và tải lại dữ liệu.
- `src/core/`: Firebase config và hàm tiện ích dùng chung.
- `src/services/`: Authentication và thao tác Firestore.
- `src/components/`: modal biểu mẫu và thông báo trạng thái.
- `src/views/`: từng màn quản trị riêng.
- `src/styles/`: kiểu giao diện chung, component và view.

## Màn và chức năng

- Tổng quan, biểu đồ tuần và trạng thái lịch.
- Lịch hẹn: lọc theo trạng thái/ngày/bác sĩ, phát hiện trùng giờ, duyệt/từ chối, đề xuất khung giờ khác và gửi thông báo cho bệnh nhân.
- Bác sĩ: tìm/lọc, tạo tài khoản bác sĩ, sửa hồ sơ, khóa/mở tài khoản.
- Bệnh nhân: tìm kiếm, xem lịch sử khám, khóa/mở tài khoản.
- Lịch làm việc: lọc theo tuần/bác sĩ, tạo/sửa/xóa có kiểm tra, khóa/mở ca và từng khung giờ.
- Yêu cầu nghỉ/đổi ca: duyệt/từ chối, khóa lịch liên quan và báo cho bệnh nhân cần sắp xếp lại lịch.
- Chuyên khoa và ca làm: thêm, sửa, ẩn/kích hoạt, xóa có kiểm tra liên kết.
- Thông báo: gửi broadcast tới bệnh nhân, bác sĩ hoặc cả hai; xem lịch sử gửi.
- Báo cáo lịch khám: tổng hợp theo tuần/tháng/năm và xuất CSV.
- Đánh giá bác sĩ và chat trực tiếp với bác sĩ.
