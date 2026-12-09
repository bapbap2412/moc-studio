function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

export async function sendOrderEmail(input: { to: string; code: string; status: string; paymentStatus: string; created?: boolean; idempotencyKey?: string }): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();
  if (!apiKey || !from) return false;

  const statusLabel: Record<string, string> = { pending: "Đang xử lý", confirmed: "Đã xác nhận", shipping: "Đang giao", completed: "Đã giao", cancelled: "Đã hủy" };
  const paymentLabel: Record<string, string> = { unpaid: "Chưa thanh toán", paid: "Đã thanh toán", refunded: "Đã hoàn tiền" };
  const subject = input.created ? `MỘC Studio đã nhận đơn ${input.code}` : `Cập nhật đơn hàng ${input.code}`;
  const text = input.created
    ? `MỘC Studio đã nhận đơn hàng ${input.code}. Trạng thái: ${statusLabel[input.status] ?? input.status}. Thanh toán: ${paymentLabel[input.paymentStatus] ?? input.paymentStatus}.`
    : `Đơn hàng ${input.code} vừa được cập nhật. Trạng thái: ${statusLabel[input.status] ?? input.status}. Thanh toán: ${paymentLabel[input.paymentStatus] ?? input.paymentStatus}.`;
  const safeText = escapeHtml(text);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
      },
      body: JSON.stringify({ from, to: [input.to], subject, text, html: `<p>${safeText}</p><p>Mã đơn: <strong>${escapeHtml(input.code)}</strong></p>` }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const details = await response.text().catch(() => "");
      console.error("Order email delivery failed:", response.status, details.slice(0, 500));
      return false;
    }
    return true;
  } catch (error) {
    console.error("Order email delivery error:", error);
    return false;
  }
}
