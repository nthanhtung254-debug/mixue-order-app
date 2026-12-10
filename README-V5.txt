MIXUE ORDER V5 CLOUD - CAI DAT
1. Sao luu JSON tu V4 truoc khi cap nhat. V5 co nut sao luu du lieu cu o man hinh dang nhap.
2. Firebase Console: chon mixue-order-quang-trung. Authentication > Sign-in method > Email/Password > Enable. Tao tai khoan quan ly va nhan vien trong Users.
3. Firestore Database: tao database (default) neu chua co. Sao luu rules hien tai, kiem tra xung dot voi app cu. Dan noi dung firestore.rules vao Rules va Publish. Khong bat test mode.
4. Tao collection users, document ID la UID chinh xac cua tung tai khoan Authentication. Field role (string) = manager hoac staff. Khong dung email lam document ID. Quan ly dang nhap dau tien de khoi tao store/config.
5. Day ma nguon len GitHub, Actions > Build Android APK. Tai artifact. Can cung chu ky APK cu de cap nhat tai cho; neu khac, sao luu truoc khi go app cu.
6. Quan ly vao Cai dat > khoi phuc JSON V4 neu can nhap don cu. Don cu duoc gop theo ID, menu duoc thay the. Kiem tra so lieu truoc khi su dung.
7. CSV mo duoc bang Excel; JSON sao luu. Android hien hop thoai chon noi luu file. Chua co XLSX goc.
8. Dong bo polling 5 giay, khong phai listener realtime. Sau khi dang nhap va dong bo lan dau, don moi duoc xep hang cuc bo khi mat mang. Can mang de dang nhap lai. Gio hang va may in rieng tung may. Cung sua mot don/cau hinh co the ghi de lan sua truoc. Nhan vien xem duoc don hang va gia tien; rules ban thu nghiem chua bao ve tung truong trong payload JSON khoi client tuy bien. Khong dung production truoc khi kiem thu va cung co rules.
9. Chua build APK, chua test Firebase that, Bluetooth, QR hay xuat file tren Android. Kiem tra API key cu con hop le va Firestore da bat. Kiem thu hai may, tai khoan staff/manager, mat mang, khoi phuc va in bill truoc khi ban hang.
