import { test, expect } from '@playwright/test';

const password = process.env.DEMO_PASSWORD || 'TroVui!2026Local';
async function login(page: import('@playwright/test').Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.locator('.sidebar')).toBeVisible();
}

test('người thuê đăng nhập thật, lưu phòng và xem hóa đơn từ MySQL', async ({ page }) => {
  await login(page, 'minh.anh@trovui.local');
  const availableRooms = await (await page.request.get('/api/rooms')).json();
  const visibleCount = Math.min(6, availableRooms.length);
  await expect(page.locator('.room-card')).toHaveCount(visibleCount);
  if (availableRooms.length > 0) {
    const saveButton = page.locator('.save-button').first();
    const old = await saveButton.getAttribute('aria-pressed');
    await saveButton.click();
    await expect(saveButton).toHaveAttribute('aria-pressed', old === 'true' ? 'false' : 'true');
    await page.reload();
    await expect(page.locator('.room-card')).toHaveCount(visibleCount);
    await expect(page.locator('.save-button').first()).toHaveAttribute(
      'aria-pressed',
      old === 'true' ? 'false' : 'true',
    );
    await page.locator('.save-button').first().click();
  } else {
    await expect(page.locator('.empty-state')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Phòng đang thuê', exact: true }).click();
  await expect(
    page.locator('.live-rental').filter({ hasText: 'Nhà An Nhiên' }).first(),
  ).toBeVisible();
  const invoices = (await (await page.request.get('/api/invoices')).json()) as {
    id: string;
    total: number;
    status: 'paid' | 'unpaid';
  }[];
  expect(invoices.length).toBeGreaterThan(0);
  const invoice = invoices.find((item) => item.id === 'HD-202610-1') || invoices[0];
  await page
    .getByRole('row')
    .filter({ hasText: invoice.id })
    .getByRole('button', { name: 'Xem chi tiết' })
    .click();
  await expect(page.getByRole('dialog').locator('.bill-total')).toContainText(
    new Intl.NumberFormat('vi-VN').format(invoice.total),
  );
  if (invoice.status === 'paid') {
    await expect(page.getByRole('dialog').locator('.paid-banner')).toBeVisible();
  } else {
    const payment = await (await page.request.get(`/api/invoices/${invoice.id}/payment`)).json();
    if (payment.configured) {
      await expect(page.getByRole('img', { name: 'Mã QR chuyển khoản ngân hàng' })).toHaveAttribute(
        'src',
        payment.qrImageUrl,
      );
    } else {
      await expect(page.getByRole('dialog')).toContainText(payment.message);
    }
  }
  await page.getByRole('button', { name: 'Đóng hộp thoại' }).click();
  await page.getByRole('button', { name: /Đăng xuất tài khoản/ }).click();
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
});

test('chủ trọ thấy đúng phòng của mình và mẫu hóa đơn lấy đơn giá từ hợp đồng', async ({
  page,
}) => {
  await login(page, 'owner@trovui.local');
  await expect(page.getByRole('heading', { name: /Chào Hoàng/ })).toBeVisible();
  await page.getByRole('button', { name: 'Quản lý phòng', exact: true }).click();
  const managedRooms = await (await page.request.get('/api/rooms/mine')).json();
  await expect(page.locator('tbody tr')).toHaveCount(managedRooms.length);
  await page.getByRole('button', { name: 'Hóa đơn & thu tiền', exact: true }).click();
  const invoices = await (await page.request.get('/api/invoices')).json();
  await expect(page.locator('tbody tr')).toHaveCount(invoices.length);
  await page.getByRole('button', { name: 'Tạo hóa đơn', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Đơn giá lấy từ hợp đồng');
  await page.getByRole('button', { name: 'Đóng hộp thoại' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
});

test('chatbot Python gợi ý theo phòng hiện có mà không xóa lịch sử', async ({ page }) => {
  await login(page, 'minh.anh@trovui.local');
  const rooms = (await (await page.request.get('/api/rooms')).json()) as {
    title: string;
    district: string;
    price: number;
  }[];
  const room = rooms[0];
  const expected = room
    ? rooms
        .filter((item) => item.district === room.district && item.price <= room.price)
        .sort((a, b) => a.price - b.price)
        .slice(0, 5)
    : [];
  const historyLoaded = page.waitForResponse(
    (response) => response.url().endsWith('/api/chat') && response.request().method() === 'GET',
  );
  await page.getByRole('button', { name: 'Trợ lý Trọ Vui', exact: true }).click();
  await historyLoaded;
  await page
    .getByRole('textbox', { name: 'Nội dung tin nhắn' })
    .fill(
      room
        ? `Tìm lại. Tìm chỗ ở tại ${room.district}, ngân sách ${room.price / 1000000} triệu.`
        : 'Tìm lại. Tìm phòng ở Thủ Đức.',
    );
  const response = page.waitForResponse(
    (result) => result.url().endsWith('/api/chat') && result.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
  expect((await response).status()).toBe(200);
  await expect(page.locator('.chat-room')).toHaveCount(expected.length, { timeout: 15000 });
  if (expected.length)
    await expect(page.locator('.chat-room').first()).toContainText(expected[0].title);
  else await expect(page.locator('.message-assistant').last()).toContainText('Chưa có phòng');
});

test('quản trị viên xem hàng chờ, cảnh báo, lịch sử và yêu cầu lý do từ chối', async ({
  page,
}, testInfo) => {
  await login(page, 'admin@trovui.local');
  await expect(
    page.getByRole('heading', { name: 'Mỗi tin đăng, thêm một sự an tâm.' }),
  ).toBeVisible();
  await expect(page.locator('.demo-pill')).toContainText('Tự động duyệt');
  await expect(page.getByRole('button', { name: /Trợ lý Trọ Vui/ })).toHaveCount(0);
  const response = await page.request.get('/api/admin/rooms?status=pending&size=15');
  expect(response.status()).toBe(200);
  const pending = await response.json();
  expect(pending.items.every((room: { checks: unknown[] }) => room.checks.length > 0)).toBe(true);
  await expect(page.locator('tbody tr')).toHaveCount(pending.items.length);
  await page.screenshot({ path: testInfo.outputPath('admin-desktop.png'), fullPage: true });
  if (pending.items.length) {
    await page.getByRole('button', { name: 'Xem và duyệt', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Kiểm tra tự động');
    await expect(dialog).toContainText('Lịch sử kiểm duyệt');
    await dialog.getByRole('radio', { name: 'Từ chối tin' }).check();
    await expect(
      dialog.getByRole('button', { name: 'Xác nhận từ chối', exact: true }),
    ).toBeDisabled();
    await dialog
      .getByRole('textbox', { name: 'Lý do kiểm duyệt' })
      .fill('Kiểm thử biểu mẫu, không gửi quyết định.');
    await expect(
      dialog.getByRole('button', { name: 'Xác nhận từ chối', exact: true }),
    ).toBeEnabled();
    await dialog.screenshot({ path: testInfo.outputPath('admin-review.png') });
    await page.keyboard.press('Escape');
  }
  const approved = await (
    await page.request.get('/api/admin/rooms?status=approved&size=50')
  ).json();
  for (const room of approved.items) {
    const detail = await (await page.request.get(`/api/admin/rooms/${room.id}`)).json();
    if (
      !detail.history.some(
        (event: { action: string; actorRole: string }) =>
          event.action === 'approved' && event.actorRole === 'system',
      )
    )
      continue;
    await page.locator('.tabs').getByRole('button', { name: 'Đã duyệt', exact: true }).click();
    await page
      .getByRole('row')
      .filter({ hasText: room.title })
      .getByRole('button', { name: 'Xem chi tiết', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toContainText('Duyệt tự động');
    await expect(page.getByRole('dialog')).toContainText('Hệ thống');
    await page.keyboard.press('Escape');
    await page.locator('.tabs').getByRole('button', { name: 'Chờ duyệt', exact: true }).click();
    break;
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.locator('.sidebar').evaluate((element) => element.getBoundingClientRect().right),
    )
    .toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
  await page.getByRole('button', { name: /^Kiểm duyệt tin/ }).click();
  await expect(page.getByRole('heading', { name: 'Kiểm duyệt tin phòng trọ.' })).toBeVisible();
  await expect
    .poll(() =>
      page.locator('.sidebar').evaluate((element) => element.getBoundingClientRect().right),
    )
    .toBeLessThanOrEqual(0);
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: testInfo.outputPath('admin-mobile.png'), fullPage: true });
});
