# Japanese Vocabulary Quiz (JLPT N4)

Web app tĩnh (HTML + CSS + JavaScript thuần, không cần build) để luyện từ vựng bằng trắc nghiệm, đọc dữ liệu từ file Excel `.xlsx` hoặc Google Sheets. Làm theo `REQUIREMENT.md`.

## 1. Cấu trúc thư mục

```
Web/
├── index.html
├── css/style.css
├── js/
│   ├── config.js           Cấu hình: tên sheet, cột, hướng quiz
│   ├── storage.js          Lưu URL Google Sheets (localStorage)
│   ├── sheet-validator.js  Kiểm tra từng dòng (data layer)
│   ├── data-source.js      Đọc .xlsx / Google Sheets (data layer)
│   ├── quiz-engine.js      Logic quiz, không đụng DOM (quiz layer)
│   ├── ui.js               Hiển thị và sự kiện (UI layer)
│   └── app.js              Kết nối 3 lớp trên
└── README.md
```

## 2. Cấu trúc dữ liệu bắt buộc

Dùng đúng 5 sheet từ vựng: `Danh từ`, `Tính từ`, `Phó từ`, `Động từ`, `Danh động từ`. Sheet `Ví dụ` không bao giờ được đọc.

Mỗi sheet có đúng 8 cột, **không có dòng tiêu đề**, đọc từ dòng 1:

| A | B | C | D | E | F | G | H |
|---|---|---|---|---|---|---|---|
| Từ chính (JP) | Nghĩa chính (VI) | JP nhiễu 1 | Nghĩa của C | JP nhiễu 2 | Nghĩa của E | JP nhiễu 3 | Nghĩa của G |

Một dòng hợp lệ = một câu hỏi. Dòng không hợp lệ bị loại và được liệt kê trong mục **Data issues** trên màn hình chính:

- A hoặc B trống.
- Cặp C/D, E/F, G/H thiếu một ô hoặc trống cả cặp (cần đủ 4 đáp án).
- Có dữ liệu ở bên phải cột H.

Dòng trống hoàn toàn được bỏ qua. Nội dung ô được giữ nguyên, không trim hay chỉnh sửa.

## 3. Chạy trên máy

Cần trình duyệt hiện đại (Chrome, Edge, Firefox, Safari bản mới).

**Cách khuyến nghị**: chạy bằng web server cục bộ, trong thư mục `Web`:

```bash
# Python
python -m http.server 8080
# hoặc Node.js
npx serve .
```

Sau đó mở `http://localhost:8080`.

Mở trực tiếp `index.html` (file://) vẫn dùng được upload `.xlsx`, nhưng Google Sheets có thể bị trình duyệt chặn, nên hãy dùng server.

### Thư viện đọc Excel (SheetJS)

Chỉ tải khi bạn chọn file `.xlsx`, từ CDN (cdnjs, dự phòng jsDelivr). Nếu muốn chạy offline, tải `xlsx.full.min.js` (bản 0.18.5) và đặt vào `js/vendor/xlsx.full.min.js`.

## 4. Kết nối Google Sheets

1. Mở Google Sheet, bấm **Share** → **General access** → **Anyone with the link** → quyền **Viewer**.
2. Kiểm tra tên 5 tab đúng từng ký tự (có dấu tiếng Việt).
3. Copy URL dạng `https://docs.google.com/spreadsheets/d/<ID>/edit…` và dán vào ô **Google Sheets URL**, bấm **Load**.
4. URL được lưu sau khi load thành công. Lần sau mở app, URL tự điền và tự tải lại.

Lưu ý:
- Link kiểu **Publish to web** (`/d/e/…`) không được hỗ trợ, hãy dùng link chia sẻ thường.
- Sheet riêng tư sẽ báo lỗi quyền truy cập.
- App đọc từng tab theo tên qua endpoint `gviz` (CSV, `headers=0` để không bị coi dòng 1 là tiêu đề).

## 5. Deploy miễn phí (site tĩnh)

Không cần build, chỉ cần đưa cả thư mục `Web` lên host:

- **GitHub Pages**: đẩy thư mục lên repo → Settings → Pages → chọn branch và thư mục gốc chứa `index.html`.
- **Netlify**: kéo thả thư mục `Web` vào trang Netlify Drop.
- **Cloudflare Pages / Vercel**: tạo project từ repo, không đặt build command, output directory là thư mục chứa `index.html`.

Host phải dùng HTTPS (các nền tảng trên đều có sẵn).

## 6. Mở rộng chế độ Việt → Nhật (chưa bật)

Trong `js/config.js`, `DIRECTIONS.VI_TO_JA` đã được định nghĩa sẵn (prompt cột B, đáp án cột A, nhiễu C/E/G) với `enabled: false`. Khi cần: bật `enabled: true` và thêm lựa chọn chế độ ở UI, truyền `directionId` vào `QuizSession`. Logic quiz không cần sửa.

## 7. Giới hạn đã biết

- Google Sheets: nếu một tab không tồn tại, Google có thể trả về tab đầu tiên thay vì báo lỗi. App phát hiện trường hợp nhiều tab trả về cùng nội dung và báo lỗi, nhưng không thể phát hiện nếu chỉ một tab bị thiếu và tab đầu tiên của file là một tab khác.
- Google Sheets (gviz): cột trộn lẫn số và chữ có thể bị đọc thiếu giá trị. Số dòng báo lỗi có thể lệch nếu sheet có nhiều dòng trống ở đầu.
- Upload `.xlsx` nên dùng khi cần độ chính xác cao nhất, vì đọc trực tiếp toàn bộ workbook.
