"use server";

import bcrypt from "bcryptjs";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import pool from "@/lib/db";
import { getSession } from "@/lib/session";
import { PHONE_REGEX } from "@/lib/admin-server";
import { isValidDateOfBirth } from "@/lib/loyalty";
import { getStoreSettings } from "@/lib/store-settings";

export type ProfileActionState = { ok: boolean; message: string };

type UserPasswordRow = RowDataPacket & { password_hash: string };

export async function updateAccountProfile(
  _previousState: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  const session = await getSession();
  if (!session || session.role !== "customer") {
    return { ok: false, message: "Vui lòng đăng nhập bằng tài khoản khách hàng." };
  }

  const fullName = String(formData.get("fullName") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const dateOfBirthInput = String(formData.get("dateOfBirth") ?? "").trim();
  const dateOfBirth = dateOfBirthInput || null;
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const newPassword = String(formData.get("newPassword") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!fullName || fullName.length > 120) {
    return { ok: false, message: "Họ tên là bắt buộc và tối đa 120 ký tự." };
  }
  if (!PHONE_REGEX.test(phone)) {
    return { ok: false, message: "Số điện thoại không hợp lệ." };
  }
  if (dateOfBirth && !isValidDateOfBirth(dateOfBirth)) {
    return { ok: false, message: "Ngày sinh không hợp lệ hoặc đang ở tương lai." };
  }

  const changingPassword = Boolean(currentPassword || newPassword || confirmPassword);
  if (changingPassword) {
    if (!currentPassword || !newPassword || !confirmPassword) {
      return { ok: false, message: "Nhập đủ mật khẩu hiện tại, mật khẩu mới và xác nhận mật khẩu mới." };
    }
    if (newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
      return { ok: false, message: "Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte." };
    }
    if (newPassword !== confirmPassword) {
      return { ok: false, message: "Xác nhận mật khẩu mới không khớp." };
    }
  }

  try {
    if (changingPassword) {
      const [rows] = await pool.execute<UserPasswordRow[]>(
        "SELECT password_hash FROM users WHERE id = ? AND role = 'customer' LIMIT 1",
        [session.userId],
      );
      const user = rows[0];
      if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
        return { ok: false, message: "Mật khẩu hiện tại không chính xác." };
      }

      const passwordHash = await bcrypt.hash(newPassword, 12);
      await pool.execute(
        "UPDATE users SET full_name = ?, phone = ?, date_of_birth = ?, password_hash = ? WHERE id = ? AND role = 'customer'",
        [fullName, phone, dateOfBirth, passwordHash, session.userId],
      );
    } else {
      await pool.execute(
        "UPDATE users SET full_name = ?, phone = ?, date_of_birth = ? WHERE id = ? AND role = 'customer'",
        [fullName, phone, dateOfBirth, session.userId],
      );
    }

    revalidatePath("/tai-khoan");
    return { ok: true, message: "Thông tin tài khoản đã được cập nhật." };
  } catch (error) {
    console.error("Account profile update error:", error);
    return { ok: false, message: "Không thể cập nhật tài khoản lúc này. Vui lòng thử lại." };
  }
}

type AddressInput = { recipientName: string; phone: string; province: string; ward: string; street: string; isDefault: boolean };

function readAddress(formData: FormData): AddressInput | string {
  const input = {
    recipientName: String(formData.get("recipientName") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
    province: String(formData.get("province") ?? "").trim(),
    ward: String(formData.get("ward") ?? "").trim(),
    street: String(formData.get("street") ?? "").trim(),
    isDefault: formData.get("isDefault") === "on",
  };
  if (!input.recipientName || input.recipientName.length > 120) return "Tên người nhận là bắt buộc và tối đa 120 ký tự.";
  if (!PHONE_REGEX.test(input.phone)) return "Số điện thoại phải gồm 10 chữ số và bắt đầu bằng 0.";
  if (!input.province || input.province.length > 100 || !input.ward || input.ward.length > 100 || !input.street || input.street.length > 255) return "Vui lòng nhập địa chỉ hợp lệ; tỉnh/thành và phường/xã tối đa 100 ký tự, đường tối đa 255 ký tự.";
  return input;
}

async function customerSession() {
  const session = await getSession();
  return session?.role === "customer" ? session : null;
}

function validAddressId(id: string) {
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) || /^[1-9]\d{0,19}$/.test(id);
}

export async function createAddress(formData: FormData): Promise<ProfileActionState> {
  const session = await customerSession();
  if (!session) return { ok: false, message: "Vui lòng đăng nhập bằng tài khoản khách hàng." };
  const input = readAddress(formData);
  if (typeof input === "string") return { ok: false, message: input };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [session.userId]);
    const [rows] = await connection.execute<RowDataPacket[]>("SELECT id FROM addresses WHERE user_id = ? AND is_default = 1 LIMIT 1 FOR UPDATE", [session.userId]);
    const makeDefault = input.isDefault || rows.length === 0;
    if (makeDefault) await connection.execute("UPDATE addresses SET is_default = 0 WHERE user_id = ? AND is_default = 1", [session.userId]);
    const [idColumns] = await connection.execute<RowDataPacket[]>("SHOW COLUMNS FROM addresses LIKE 'id'");
    const addressIdAutoIncrement = String(idColumns[0]?.Extra ?? "").toLowerCase().includes("auto_increment");
    if (addressIdAutoIncrement) {
      await connection.execute(
        `INSERT INTO addresses (user_id, recipient_name, phone, province, ward, street, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [session.userId, input.recipientName, input.phone, input.province, input.ward, input.street, makeDefault ? 1 : 0],
      );
    } else {
      await connection.execute(
        `INSERT INTO addresses (id, user_id, recipient_name, phone, province, ward, street, is_default)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [randomUUID(), session.userId, input.recipientName, input.phone, input.province, input.ward, input.street, makeDefault ? 1 : 0],
      );
    }
    await connection.commit();
    revalidatePath("/tai-khoan");
    return { ok: true, message: "Đã thêm địa chỉ." };
  } catch (error) {
    await connection.rollback();
    console.error("Create account address error:", error);
    return { ok: false, message: "Không thể thêm địa chỉ lúc này. Vui lòng thử lại." };
  } finally { connection.release(); }
}

export async function updateAddress(addressId: string, formData: FormData): Promise<ProfileActionState> {
  const session = await customerSession();
  if (!session) return { ok: false, message: "Vui lòng đăng nhập bằng tài khoản khách hàng." };
  if (!validAddressId(addressId)) return { ok: false, message: "Địa chỉ không hợp lệ." };
  const input = readAddress(formData);
  if (typeof input === "string") return { ok: false, message: input };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>("SELECT id, is_default FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE", [addressId, session.userId]);
    const address = rows[0] as (RowDataPacket & { is_default: number }) | undefined;
    if (!address) { await connection.rollback(); return { ok: false, message: "Không tìm thấy địa chỉ." }; }
    if (input.isDefault) await connection.execute("UPDATE addresses SET is_default = 0 WHERE user_id = ? AND is_default = 1", [session.userId]);
    const keepDefault = input.isDefault || Number(address.is_default) === 1;
    await connection.execute(
      `UPDATE addresses SET recipient_name = ?, phone = ?, province = ?, ward = ?, street = ?, is_default = ?
       WHERE id = ? AND user_id = ?`,
      [input.recipientName, input.phone, input.province, input.ward, input.street, keepDefault ? 1 : 0, addressId, session.userId],
    );
    await connection.commit();
    revalidatePath("/tai-khoan");
    return { ok: true, message: "Đã cập nhật địa chỉ." };
  } catch (error) {
    await connection.rollback();
    console.error("Update account address error:", error);
    return { ok: false, message: "Không thể cập nhật địa chỉ lúc này. Vui lòng thử lại." };
  } finally { connection.release(); }
}

export async function setDefaultAddress(addressId: string): Promise<ProfileActionState> {
  const session = await customerSession();
  if (!session) return { ok: false, message: "Vui lòng đăng nhập bằng tài khoản khách hàng." };
  if (!validAddressId(addressId)) return { ok: false, message: "Địa chỉ không hợp lệ." };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>("SELECT id FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE", [addressId, session.userId]);
    if (!rows.length) { await connection.rollback(); return { ok: false, message: "Không tìm thấy địa chỉ." }; }
    await connection.execute("UPDATE addresses SET is_default = 0 WHERE user_id = ? AND is_default = 1", [session.userId]);
    await connection.execute("UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?", [addressId, session.userId]);
    await connection.commit();
    revalidatePath("/tai-khoan");
    return { ok: true, message: "Đã đặt làm địa chỉ mặc định." };
  } catch (error) {
    await connection.rollback();
    console.error("Set default address error:", error);
    return { ok: false, message: "Không thể đổi địa chỉ mặc định lúc này." };
  } finally { connection.release(); }
}

export async function deleteAddress(addressId: string): Promise<ProfileActionState> {
  const session = await customerSession();
  if (!session) return { ok: false, message: "Vui lòng đăng nhập bằng tài khoản khách hàng." };
  if (!validAddressId(addressId)) return { ok: false, message: "Địa chỉ không hợp lệ." };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>("SELECT id, is_default FROM addresses WHERE id = ? AND user_id = ? FOR UPDATE", [addressId, session.userId]);
    const address = rows[0] as (RowDataPacket & { is_default: number }) | undefined;
    if (!address) { await connection.rollback(); return { ok: false, message: "Không tìm thấy địa chỉ." }; }
    await connection.execute("DELETE FROM addresses WHERE id = ? AND user_id = ?", [addressId, session.userId]);
    if (Number(address.is_default) === 1) {
      const [remaining] = await connection.execute<RowDataPacket[]>("SELECT id FROM addresses WHERE user_id = ? ORDER BY id LIMIT 1 FOR UPDATE", [session.userId]);
      if (remaining[0]) await connection.execute("UPDATE addresses SET is_default = 1 WHERE id = ? AND user_id = ?", [remaining[0].id, session.userId]);
    }
    await connection.commit();
    revalidatePath("/tai-khoan");
    return { ok: true, message: "Đã xóa địa chỉ." };
  } catch (error) {
    await connection.rollback();
    console.error("Delete account address error:", error);
    return { ok: false, message: "Không thể xóa địa chỉ lúc này." };
  } finally { connection.release(); }
}

export async function createOrderRequest(orderId: string, requestType: "cancel" | "return", reason: string, attachmentIds: string[] = []): Promise<ProfileActionState> {
  const session = await customerSession();
  if (!session) return { ok: false, message: "Vui lòng đăng nhập bằng tài khoản khách hàng." };
  if (!validAddressId(orderId) || !["cancel", "return"].includes(requestType)) return { ok: false, message: "Yêu cầu không hợp lệ." };
  if (!Array.isArray(attachmentIds) || attachmentIds.length > 3 || (requestType !== "return" && attachmentIds.length > 0) || attachmentIds.some((id) => !validAddressId(id)) || new Set(attachmentIds).size !== attachmentIds.length) {
    return { ok: false, message: "Tệp đính kèm không hợp lệ. Mỗi yêu cầu hoàn trả nhận tối đa 3 ảnh hoặc video." };
  }
  const cleanReason = reason.trim();
  if (cleanReason.length < 5 || cleanReason.length > 1000) return { ok: false, message: "Vui lòng nhập lý do từ 5 đến 1.000 ký tự." };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      `SELECT o.id, o.status,
        (SELECT DATEDIFF(NOW(), MAX(h.created_at)) FROM order_status_history h
         WHERE h.order_id = o.id AND h.status = 'completed') AS delivered_days_ago
       FROM orders o WHERE o.id = ? AND o.user_id = ? FOR UPDATE`,
      [orderId, session.userId],
    );
    const order = rows[0] as (RowDataPacket & { status: string; delivered_days_ago: number | null }) | undefined;
    if (!order) { await connection.rollback(); return { ok: false, message: "Không tìm thấy đơn hàng." }; }
    if (requestType === "cancel" && !["pending", "confirmed"].includes(order.status)) {
      await connection.rollback();
      return { ok: false, message: "Không thể hủy đơn khi đơn đã chuyển sang giao hàng. Chỉ đơn đang chờ xử lý hoặc đã xác nhận mới được yêu cầu hủy." };
    }
    if (requestType === "return") {
      const settings = await getStoreSettings();
      if (order.status !== "completed" || order.delivered_days_ago == null || Number(order.delivered_days_ago) > settings.returnDays) {
        await connection.rollback();
        return { ok: false, message: `Chỉ nhận yêu cầu hoàn trả cho đơn đã giao trong ${settings.returnDays} ngày.` };
      }
    }
    const [existing] = await connection.execute<RowDataPacket[]>("SELECT id FROM customer_order_requests WHERE order_id = ? AND status = 'pending' LIMIT 1", [orderId]);
    if (existing.length) { await connection.rollback(); return { ok: false, message: "Đơn hàng đã có yêu cầu đang chờ xử lý." }; }
    const [requestResult] = await connection.execute<ResultSetHeader>("INSERT INTO customer_order_requests (order_id, user_id, request_type, reason) VALUES (?, ?, ?, ?)", [orderId, session.userId, requestType, cleanReason]);
    if (attachmentIds.length > 0) {
      const placeholders = attachmentIds.map(() => "?").join(", ");
      const [attachments] = await connection.execute<RowDataPacket[]>(
        `SELECT id FROM customer_order_request_attachments
         WHERE id IN (${placeholders}) AND order_id = ? AND user_id = ? AND request_id IS NULL FOR UPDATE`,
        [...attachmentIds, orderId, session.userId],
      );
      if (attachments.length !== attachmentIds.length) {
        await connection.rollback();
        return { ok: false, message: "Một số tệp đính kèm không còn hợp lệ. Vui lòng tải lên lại." };
      }
      await connection.execute(
        `UPDATE customer_order_request_attachments SET request_id = ?
         WHERE id IN (${placeholders}) AND order_id = ? AND user_id = ? AND request_id IS NULL`,
        [requestResult.insertId, ...attachmentIds, orderId, session.userId],
      );
    }
    await connection.commit();
    revalidatePath(`/tai-khoan/don-hang/${orderId}`);
    revalidatePath("/admin/yeu-cau-don-hang");
    return { ok: true, message: "Đã gửi yêu cầu. Cửa hàng sẽ xem xét và cập nhật trạng thái." };
  } catch (error) {
    await connection.rollback();
    console.error("Create customer order request error:", error);
    return { ok: false, message: "Không thể gửi yêu cầu lúc này." };
  } finally { connection.release(); }
}
