// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, type Router } from 'vue-router'
import App from './App.vue'
import { api, ApiError } from './api/client'
import type { components } from './api/generated'
import { createAppRouter } from './router'
import { sessionKey } from './stores/auth'

vi.mock('./api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/client')>()),
  api: { login: vi.fn(), me: vi.fn(), logout: vi.fn(), conversations: vi.fn() },
}))

const user = {
  id: 8,
  name: '测试用户',
  account: 'U008',
  role: 'OPS',
  departmentId: 2,
  departmentName: '运维部',
  position: '值班员',
  status: 'ACTIVE',
  sharedGroups: [],
} satisfies components['schemas']['UserProfile']
const login = { user, token: 'session-a', expiresAt: '2099-01-01T00:00:00Z' }
const empty = {
  page: 1,
  pageSize: 20,
  total: 0,
  items: [],
} satisfies components['schemas']['ConversationPage']
const item = {
  id: 4,
  code: 'C004',
  name: '服务保障群',
  type: 'GROUP',
  memberCount: 3,
  lastMessage: null,
  hasMention: false,
} satisfies components['schemas']['ConversationSummary']
let view: VueWrapper
let router: Router

async function open(path: string) {
  const pinia = createPinia()
  router = createAppRouter(pinia, createMemoryHistory())
  await router.push(path)
  view = mount(App, { attachTo: document.body, global: { plugins: [pinia, router] } })
  await flushPromises()
}
async function submit() {
  await view.get('#account').setValue(' U008 ')
  await view.get('#password').setValue(' a password ')
  await view.get('form').trigger('submit')
  await flushPromises()
}
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(api.login).mockResolvedValue(login)
  vi.mocked(api.me).mockResolvedValue(user)
  vi.mocked(api.conversations).mockResolvedValue(empty)
  vi.mocked(api.logout).mockResolvedValue(undefined)
})
afterEach(() => {
  view?.unmount()
  sessionStorage.clear()
  document.body.innerHTML = ''
})

it('validates without requests and distinguishes bad credentials from an expired session', async () => {
  await open('/login')
  await view.get('form').trigger('submit')
  expect(view.text()).toContain('请输入账号')
  expect(document.activeElement?.id).toBe('account')
  expect(api.login).not.toHaveBeenCalled()
  vi.mocked(api.login).mockRejectedValueOnce(new ApiError(401, 'UNAUTHORIZED'))
  await submit()
  expect(api.login).toHaveBeenCalledWith({ account: 'U008', password: ' a password ' })
  expect(view.get('[role=alert]').text()).toContain('账号或密码错误')
  expect(document.activeElement?.id).toBe('password')
  expect(view.get<HTMLInputElement>('#password').element.value).toBe('')
  expect(router.currentRoute.value.fullPath).toBe('/login')
})

it('blocks repeat submissions, then opens the requested conversation list and signs out', async () => {
  let finish!: (response: typeof login) => void
  vi.mocked(api.login).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  vi.mocked(api.conversations).mockResolvedValueOnce({ ...empty, items: [item], total: 1 })
  await open('/messages?cid=4')
  expect(router.currentRoute.value.query.redirect).toBe('/messages?cid=4')
  await submit()
  expect(view.get('button[type=submit]').attributes('disabled')).toBeDefined()
  await view.get('form').trigger('submit')
  expect(api.login).toHaveBeenCalledTimes(1)
  finish(login)
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/messages?cid=4')
  expect(view.text()).toContain(item.name)
  expect(view.text()).toContain('还没有消息')
  expect(sessionStorage.getItem(sessionKey)).toBe(login.token)
  await view.get('[aria-haspopup=menu]').trigger('click')
  await view.get('[role=menuitem]').trigger('click')
  await flushPromises()
  expect(api.logout).toHaveBeenCalledWith(login.token)
  expect(sessionStorage.getItem(sessionKey)).toBeNull()
  expect(router.currentRoute.value.path).toBe('/login')
  expect(view.text()).not.toContain(item.name)
})

it.each(['//outside.example', '/admin/users', '/login', 'https://outside.example'])(
  'rejects unsafe or inaccessible login redirects: %s',
  async (redirect) => {
    await open('/login?redirect=' + encodeURIComponent(redirect))
    await submit()
    expect(router.currentRoute.value.path).toBe('/work')
    expect(view.find('a[href="/messages"]').exists()).toBe(true)
  },
)

it('restores a session and isolates admin and business routes before fetching any messages', async () => {
  sessionStorage.setItem(sessionKey, login.token)
  vi.mocked(api.me).mockResolvedValue({ ...user, role: 'ADMIN' })
  await open('/messages')
  expect(api.me).toHaveBeenCalledWith(login.token)
  expect(api.conversations).not.toHaveBeenCalled()
  expect(router.currentRoute.value.path).toBe('/403')
  expect(view.find('a[href="/messages"]').exists()).toBe(false)
  await router.push('/admin')
  expect(router.currentRoute.value.path).toBe('/admin/users')
  expect(view.text()).toContain('用户与权限')
})

it('keeps business users out of admin and manager-only pages, and handles missing routes', async () => {
  sessionStorage.setItem(sessionKey, login.token)
  await open('/admin/audit')
  expect(router.currentRoute.value.path).toBe('/403')
  expect(view.find('a[href="/admin/users"]').exists()).toBe(false)
  await router.push('/dashboard')
  expect(router.currentRoute.value.path).toBe('/403')
  await router.push('/missing')
  expect(view.text()).toContain('页面不存在')
})

it('keeps the original route during a temporary profile failure and retries', async () => {
  sessionStorage.setItem(sessionKey, login.token)
  vi.mocked(api.me).mockRejectedValueOnce(new ApiError(503))
  await open('/messages')
  expect(view.text()).toContain('无法获取账号信息')
  expect(api.conversations).not.toHaveBeenCalled()
  await view.get('button').trigger('click')
  await flushPromises()
  expect(api.me).toHaveBeenCalledTimes(2)
  expect(router.currentRoute.value.path).toBe('/messages')
  expect(view.text()).toContain('还没有可访问的会话')
})

it('does not restore a disabled account or show messages from the previous session', async () => {
  sessionStorage.setItem(sessionKey, login.token)
  vi.mocked(api.me).mockResolvedValueOnce({ ...user, status: 'DISABLED' })
  await open('/messages')
  expect(sessionStorage.getItem(sessionKey)).toBeNull()
  expect(view.text()).toContain('账号已停用')
  expect(api.conversations).not.toHaveBeenCalled()
})

it('restores the selected page and keeps its position when selecting a conversation', async () => {
  sessionStorage.setItem(sessionKey, login.token)
  vi.mocked(api.conversations).mockResolvedValueOnce({ ...empty, page: 2, total: 21, items: [item] })
  await open('/messages?page=2&cid=C004')
  expect(api.conversations).toHaveBeenCalledWith(
    login.token,
    { page: 2, pageSize: 20 },
    expect.any(AbortSignal),
  )
  expect(view.get('h2').text()).toBe(item.name)
  await view.get('button[aria-pressed]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query).toMatchObject({ page: '2', cid: '4' })
})

it('does not render a successful login or retain a token for a disabled profile', async () => {
  vi.mocked(api.login).mockResolvedValueOnce({ ...login, user: { ...user, status: 'DISABLED' } })
  await open('/login')
  await submit()
  expect(view.get('[role=alert]').text()).toContain('账号已停用')
  expect(sessionStorage.getItem(sessionKey)).toBeNull()
  expect(api.conversations).not.toHaveBeenCalled()
})

it.each(['me', 'conversations'] as const)('clears a rejected session on %s', async (operation) => {
  sessionStorage.setItem(sessionKey, login.token)
  vi.mocked(api[operation]).mockRejectedValueOnce(new ApiError(401, 'TOKEN_EXPIRED'))
  await open('/messages')
  expect(sessionStorage.getItem(sessionKey)).toBeNull()
  expect(router.currentRoute.value.fullPath).toBe('/login?reason=expired')
  expect(view.text()).toContain('登录已过期')
})

it('shows a retryable conversation failure without pretending the page is empty', async () => {
  sessionStorage.setItem(sessionKey, login.token)
  vi.mocked(api.conversations).mockRejectedValueOnce(new ApiError(503))
  await open('/messages')
  expect(view.text()).not.toContain('还没有可访问的会话')
  await view.get('[role=alert] button').trigger('click')
  await flushPromises()
  expect(api.conversations).toHaveBeenCalledTimes(2)
  expect(view.text()).toContain('还没有可访问的会话')
})
