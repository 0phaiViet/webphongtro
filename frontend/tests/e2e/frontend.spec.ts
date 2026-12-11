import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
});

test('lọc phòng theo khu vực và giá, lưu yêu thích sau khi tải lại', async ({ page }) => {
  await expect(page.locator('.room-card')).toHaveCount(6);
  await page.getByRole('combobox', { name: 'Chọn khu vực' }).selectOption('Thủ Đức');
  await page.getByRole('combobox', { name: 'Chọn khoảng giá' }).selectOption('under3');
  await page.getByRole('button', { name: 'Tìm phòng', exact: true }).click();
  await expect(page.locator('.room-card')).toHaveCount(1);
  await expect(page.locator('.room-title')).toHaveText('Phòng có ban công, gần làng Đại học');
  await page.getByRole('button', { name: 'Lưu phòng', exact: true }).click();
  await page.getByRole('button', { name: /Phòng đã lưu/ }).click();
  await expect(page.locator('.room-card')).toHaveCount(1);
  await page.reload();
  await expect(page.locator('.room-card')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Bỏ lưu phòng' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('đăng phòng từ chủ trọ và tìm thấy ở màn hình người thuê', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('landlord');
  await page.getByRole('button', { name: 'Đăng phòng mới' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Tiêu đề tin đăng').fill('Phòng thử nghiệm có ban công');
  await dialog.getByLabel('Địa chỉ', { exact: true }).fill('12 Đường số 1, Linh Trung');
  await dialog.getByLabel('Mô tả').fill('Phòng mẫu để kiểm tra luồng đăng tin.');
  await dialog.getByRole('button', { name: 'Đăng phòng mẫu' }).click();
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('tenant');
  await page
    .getByRole('textbox', { name: 'Tìm theo tên đường, khu vực, tên phòng' })
    .fill('thử nghiệm');
  await page.getByRole('button', { name: 'Tìm phòng', exact: true }).click();
  await expect(page.locator('.room-card')).toHaveCount(1);
  await expect(page.locator('.room-title')).toHaveText('Phòng thử nghiệm có ban công');
});

test('chặn hóa đơn trùng, tính điện nước và chỉ chủ trọ được xác nhận thu', async ({ page }) => {
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('landlord');
  await page.getByRole('button', { name: /Hóa đơn & thu tiền/ }).click();
  await page.getByRole('button', { name: 'Tạo hóa đơn', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Tạo hóa đơn mẫu' }).click();
  await expect(dialog.getByRole('alert')).toContainText('đã có hóa đơn');
  await dialog.getByLabel('Kỳ thu').fill('2026-11');
  await dialog.getByLabel('Chỉ số điện mới (kWh)').fill('1412');
  await dialog.getByLabel('Chỉ số nước mới (m³)').fill('100');
  await expect(dialog.locator('.invoice-preview > strong')).toContainText('3.650.000 đ');
  await dialog.getByRole('button', { name: 'Tạo hóa đơn mẫu' }).click();
  const invoiceRow = page.getByRole('row').filter({ hasText: 'HD-202611-201' });
  await invoiceRow.getByRole('button', { name: 'Xem', exact: true }).click();
  await expect(page.getByRole('dialog').locator('.bill-total')).toContainText('3.650.000 đ');
  await page.getByRole('button', { name: 'Xác nhận đã thu (demo)' }).click();
  await expect(page.getByRole('dialog').locator('.paid-banner')).toBeVisible();
  await page.getByRole('button', { name: 'Đóng hộp thoại' }).click();
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('tenant');
  await page.getByRole('button', { name: 'Phòng đang thuê', exact: true }).click();
  await page
    .getByRole('row')
    .filter({ hasText: 'HD-202610-201' })
    .getByRole('button', { name: 'Xem', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Xác nhận đã thu (demo)' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toContainText('không dùng để chuyển tiền');
});

test('chatbot mô phỏng trả phòng phù hợp ngân sách và khu vực', async ({ page }) => {
  await page.getByRole('button', { name: /Trợ lý Trọ Vui/ }).click();
  await page.getByRole('button', { name: 'Phòng dưới 3 triệu ở Thủ Đức' }).click();
  await expect(page.locator('.chat-room')).toHaveCount(1);
  await expect(page.locator('.chat-room')).toContainText('Phòng có ban công');
  await expect(page.locator('.chat-room')).toContainText('2,8 triệu');
});

test('mobile không tràn ngang và menu, bộ lọc, modal dùng được', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('landlord');
  await expect(page.getByRole('heading', { name: /Một ngày quản lý/ })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('tenant');
  await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
  await page.getByRole('dialog').getByLabel('Loại phòng').selectOption('Studio');
  await page.getByRole('button', { name: 'Áp dụng bộ lọc' }).click();
  await expect(page.locator('.room-card')).toHaveCount(2);
  await page.locator('.room-title').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('các trang không lỗi JavaScript, chụp giao diện desktop và mobile', async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  await expect(page.locator('.room-card')).toHaveCount(6);
  await page.screenshot({ path: testInfo.outputPath('desktop.png'), fullPage: true });
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('landlord');
  await page.screenshot({ path: testInfo.outputPath('landlord.png'), fullPage: true });
  for (const route of ['rooms', 'tenants', 'invoices', 'chat']) {
    await page.goto(`/#${route}`);
    await expect(page.locator('main h1')).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
  }
  await page.getByRole('combobox', { name: 'Chuyển vai trò sử dụng' }).selectOption('tenant');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Mở menu điều hướng' }).click();
  await page.getByRole('button', { name: 'Phòng đang thuê', exact: true }).click();
  await expect(page.locator('.rental-summary')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  expect(errors).toEqual([]);
});
