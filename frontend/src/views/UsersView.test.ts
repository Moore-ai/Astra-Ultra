// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises, type VueWrapper } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { listAdminUsers, changeUser } from '../api/adminUsers'
import { useAuth } from '../stores/auth'
import UsersView from './UsersView.vue'
import type { components } from '../api/generated'
vi.mock('../api/adminUsers', () => ({ listAdminUsers: vi.fn(), changeUser: vi.fn() }))
const admin = {
  id: 1,
  name: '林晓宁',
  account: 'SA01',
  role: 'ADMIN',
  status: 'ACTIVE',
  departmentName: '系统管理',
  departmentId: 1,
  position: '管理员',
  sharedGroups: [],
} satisfies components['schemas']['UserProfile']
const other = { ...admin, id: 2, account: 'U002', name: '周明', builtin: false }
const page = {
  items: [other],
  page: 1,
  pageSize: 20,
  total: 1,
  stats: { total: 2, active: 1, disabled: 1, roleCounts: { ADMIN: 2 } },
}
const list = vi.mocked(listAdminUsers)
let view: VueWrapper
beforeEach(async () => {
  vi.resetAllMocks()
  list.mockResolvedValue(page)
  const pinia = createPinia()
  const auth = useAuth(pinia)
  auth.token = 'synthetic'
  auth.user = admin
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: UsersView }],
  })
  await router.push('/')
  view = mount(UsersView, { global: { plugins: [pinia, router] } })
  await flushPromises()
})
afterEach(() => {
  view.unmount()
  sessionStorage.clear()
})
it('blocks removal of the last enabled administrator even if the role distribution says two', async () => {
  await view.get('tbody button').trigger('click')
  await flushPromises()
  await view.get('input[value="OPS"]').setValue(true)
  expect(list).toHaveBeenLastCalledWith(
    'synthetic',
    { role: 'ADMIN', status: 'ACTIVE', page: 1, pageSize: 1 },
    expect.any(AbortSignal),
  )
  expect(view.get('[role=alert]').text()).toContain('至少保留')
  expect(view.get('dialog .primary').attributes('disabled')).toBeDefined()
  expect(changeUser).not.toHaveBeenCalled()
})
it('fails closed on a failed admin check and permits a deliberate retry', async () => {
  list.mockRejectedValueOnce(new Error('network'))
  await view.get('tbody button').trigger('click')
  await flushPromises()
  await view.get('input[value="OPS"]').setValue(true)
  expect(view.get('dialog .primary').attributes('disabled')).toBeDefined()
  list.mockResolvedValueOnce({ ...page, total: 2 })
  await view.get('[role=alert] button').trigger('click')
  await flushPromises()
  expect(view.get('dialog .primary').attributes('disabled')).toBeUndefined()
  vi.mocked(changeUser).mockRejectedValueOnce(new Error('network'))
  await view.get('dialog .primary').trigger('click')
  await flushPromises()
  expect(view.get('[role=alert]').text()).toContain('操作未完成')
  expect(view.get<HTMLInputElement>('input[value="OPS"]').element.checked).toBe(true)
})
