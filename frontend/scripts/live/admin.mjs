/**
 * Real-browser M4 smoke flow for the pending Core admin endpoints.
 *
 * The caller supplies a fresh ADMIN session for LIVE013 and a synchronous SQL
 * reader connected to the disposable database.  Mutations are made through
 * the visible UI so the API, authorization and audit writes stay real.
 */
export async function admin({ page, expect, snap, sql }) {
  const startId = Number(sql('SELECT COALESCE(MAX(id),0) FROM audit_log')[0][0])

  const row = () => page.locator('[data-user-id="12"]')
  const usersTable = page.locator('[aria-label="账号表格"]')

  const status = () => sql('SELECT status FROM iam_user WHERE id = 12')[0][0]
  const role = () => sql('SELECT role FROM iam_user WHERE id = 12')[0][0]

  async function waitForUsers() {
    await expect(usersTable).toBeVisible({ timeout: 15_000 })
    await expect(page.locator('[aria-busy="false"]')).toHaveCount(1, { timeout: 15_000 })
  }

  async function filterUsers({ account = 'LIVE012', roleName = 'FRONTLINE', accountStatus = 'ACTIVE' } = {}) {
    const search = page.getByLabel('搜索账号')
    await search.fill(account)
    // Search is debounced; Enter commits q synchronously before the role and
    // status requests below, avoiding a stale unfiltered request race.
    await search.press('Enter')
    await page.getByLabel('按角色筛选').selectOption(roleName)
    await page.getByLabel('按状态筛选').selectOption(accountStatus)
    await waitForUsers()
  }

  async function saveRole(nextRole) {
    const user = row()
    await expect(user).toBeVisible()
    await user.getByRole('button', { name: '修改角色', exact: true }).click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.locator(`input[type="radio"][value="${nextRole}"]`).check()
    await dialog.getByRole('button', { name: '保存角色', exact: true }).click()
    await expect(dialog).toHaveCount(0, { timeout: 15_000 })
  }

  await page.goto('/admin/users', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: '用户与权限' })).toBeVisible()
  await filterUsers()
  await expect(row()).toContainText('LIVE012')
  await expect(row()).toContainText('联调一线')
  await expect(row()).toContainText('一线员工')
  await expect(row()).toContainText('启用')
  await snap('admin-users')

  // Status: ACTIVE -> DISABLED -> ACTIVE, all through the confirmation UI.
  await row().getByRole('button', { name: '停用', exact: true }).click()
  const disableDialog = page.getByRole('dialog')
  await expect(disableDialog).toContainText('停用账号「联调一线」？')
  await disableDialog.getByRole('button', { name: '确认停用', exact: true }).click()
  await expect(row()).toHaveCount(0, { timeout: 15_000 })
  expect(status()).toBe('DISABLED')

  await page.getByLabel('按状态筛选').selectOption('DISABLED')
  await waitForUsers()
  await expect(row()).toContainText('停用')
  await row().getByRole('button', { name: '启用', exact: true }).click()
  await expect(row()).toHaveCount(0, { timeout: 15_000 })
  expect(status()).toBe('ACTIVE')

  // Role: FRONTLINE -> OPS -> FRONTLINE.  Move the role filter with each
  // mutation because the changed row correctly leaves the previous result set.
  await page.getByLabel('按状态筛选').selectOption('ACTIVE')
  await page.getByLabel('按角色筛选').selectOption('FRONTLINE')
  await waitForUsers()
  await saveRole('OPS')
  expect(role()).toBe('OPS')

  await page.getByLabel('按角色筛选').selectOption('OPS')
  await waitForUsers()
  await expect(row()).toContainText('运维人员')
  await saveRole('FRONTLINE')
  expect(role()).toBe('FRONTLINE')

  await page.getByLabel('按角色筛选').selectOption('FRONTLINE')
  await waitForUsers()
  await expect(row()).toContainText('一线员工')
  await expect(row()).toContainText('启用')
  await snap('admin-users-restored')
  const changes = sql(`SELECT id,action_type FROM audit_log WHERE id > ${startId}
    AND actor_id=13 AND target_code='LIVE012' ORDER BY id`)
  expect(changes.map((row) => row[1])).toEqual([
    'ACCOUNT_DISABLED',
    'ACCOUNT_ENABLED',
    'ACCOUNT_ROLE_CHANGED',
    'ACCOUNT_ROLE_CHANGED',
  ])

  // Keep the range local and include yesterday so a UTC/local midnight does
  // not make the just-written audit rows fall outside the filter.
  const dates = await page.evaluate(() => {
    const format = (value) => {
      const pad = (part) => String(part).padStart(2, '0')
      return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
    }
    const today = new Date()
    const from = new Date(today)
    from.setDate(today.getDate() - 1)
    return { from: format(from), to: format(today) }
  })

  const auditRows = page.getByTestId('audit-row')
  const auditTable = page.locator('.table-card')
  async function waitForAudit() {
    await expect(auditTable).toHaveAttribute('aria-busy', 'false', { timeout: 15_000 })
  }
  async function submitAudit() {
    await page.getByTestId('filter-submit').click()
    await waitForAudit()
  }

  await page.goto('/admin/audit', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: '审计日志' })).toBeVisible()
  await waitForAudit()
  const nextPage = page.getByRole('button', { name: '下一页', exact: true })
  if (await nextPage.isEnabled()) {
    const first = await auditRows.first().getAttribute('aria-label')
    await nextPage.click()
    await waitForAudit()
    await expect(auditRows.first()).not.toHaveAttribute('aria-label', first)
    await snap('admin-page-two')
    await page.getByRole('button', { name: '上一页', exact: true }).click()
    await waitForAudit()
    await expect(auditRows.first()).toHaveAttribute('aria-label', first)
  }

  // Exercise time, actor, type and keyword controls against the four writes
  // above.  The actor is an exact account lookup, while LIVE012 is its target
  // code; neither field contains credentials or message text.
  await page.getByTestId('filter-from').fill(dates.from)
  await page.getByTestId('filter-to').fill(dates.to)
  await page.getByTestId('filter-actor').fill('LIVE013')
  await page.getByTestId('filter-keyword').fill('LIVE012')
  await page.getByTestId('filter-action').selectOption('')
  await submitAudit()
  for (const [id] of changes)
    await expect(page.getByLabel('查看审计记录 ' + id, { exact: true })).toBeVisible()
  const mutationRows = await auditRows.allTextContents()
  expect(mutationRows.length).toBeGreaterThanOrEqual(4)
  expect(mutationRows.some((text) => text.includes('停用账号'))).toBe(true)
  expect(mutationRows.some((text) => text.includes('启用账号'))).toBe(true)
  expect(mutationRows.filter((text) => text.includes('修改角色')).length).toBeGreaterThanOrEqual(2)
  expect(mutationRows.every((text) => text.includes('LIVE012'))).toBe(true)
  await snap('admin-audit')

  await page.getByLabel('每页条数').selectOption('50')
  await waitForAudit()
  await expect(page.getByLabel('每页条数')).toHaveValue('50')

  await page.getByTestId('filter-action').selectOption('ACCOUNT_ROLE_CHANGED')
  await submitAudit()
  await expect.poll(() => auditRows.count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2)
  expect((await auditRows.allTextContents()).every((text) => text.includes('修改角色'))).toBe(true)
  await auditRows.first().click()
  const detail = page.getByRole('dialog', { name: '审计记录详情' })
  await expect(detail).toContainText('LIVE012')
  const safeText = await detail.innerText()
  expect(safeText).not.toContain('请核对合成样本的复测结果。')
  expect(safeText).not.toMatch(/(?:password|apiKey|Bearer|提示词原文)/i)
  await snap('admin-audit-detail')
  await detail.getByRole('button', { name: '关闭详情', exact: true }).click()
  await expect(detail).toHaveCount(0)
}
