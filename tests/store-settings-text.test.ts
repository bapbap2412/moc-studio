import assert from "node:assert/strict";
import test from "node:test";
import { readTextSetting } from "../lib/store-settings-text";

const cleanTagline = "Thời trang tối giản từ chất liệu tự nhiên. Thiết kế tại Sài Gòn, may thủ công bởi những người thợ Việt.";

test("store settings replaces text with Vietnamese characters lost as question marks", () => {
  assert.equal(readTextSetting("Th?i trang t?i gi?n t? ch?t li?u t? nhi?n", cleanTagline), cleanTagline);
  assert.equal(readTextSetting("180 Cao L?, Ph??ng Ch?nh H?ng, H? Ch? Minh, Vi?t Nam", "180 Cao Lỗ, Phường Chánh Hưng, Hồ Chí Minh, Việt Nam"), "180 Cao Lỗ, Phường Chánh Hưng, Hồ Chí Minh, Việt Nam");
});

test("store settings preserves valid Vietnamese and ordinary punctuation", () => {
  const valid = "Khách hàng có thể hỏi cửa hàng về chính sách đổi trả. Cam kết phục vụ rõ ràng, tận tâm.";
  assert.equal(readTextSetting(valid, cleanTagline), valid);
  assert.equal(readTextSetting("Bạn có câu hỏi? Liên hệ chúng tôi.", cleanTagline), "Bạn có câu hỏi? Liên hệ chúng tôi.");
  assert.equal(readTextSetting("Nội dung lỗi �", cleanTagline), cleanTagline);
});
