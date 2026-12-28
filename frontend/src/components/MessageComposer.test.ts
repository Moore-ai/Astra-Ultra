// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import type { components } from '../api/generated'
import MessageComposer from './MessageComposer.vue'
import { useAuth } from '../stores/auth'

const { sendMessage } = vi.hoisted(() => ({ sendMessage: vi.fn() }))
vi.mock('../api/send', () => ({
  sendMessage,
  createIdempotencyKey: () => 'generated-key',
}))

type Schemas = components['schemas']
const user = {
  id: 8,
  account: 'U008',
  name: '我',
  departmentId: 2,
  departmentName: '运维部',
  position: '值班员',
  role: 'OPS',
  status: 'ACTIVE',
  leaderId: null,
  leaderName: null,
  sharedGroups: [],
} satisfies Schemas['UserProfile']
const alice = {
  id: 9,
  account: 'U009',
  name: '李敏',
  departmentId: 2,
  departmentName: '运维部',
  position: '工程师',
  role: 'OPS',
  status: 'ACTIVE',
  leaderId: null,
  leaderName: null,
} satisfies Schemas['UserSummary']
const disabled = { ...alice, id: 10, name: '停用用户', status: 'DISABLED' } satisfies Schemas['UserSummary']
const conversation = {
  id: 4,
  code: 'C004',
  type: 'GROUP',
  name: '高校保障群',
  members: [user, alice, disabled],
  visibleMessageCount: 2,
} satisfies Schemas['ConversationDetail']
const quote = {
  id: 801,
  code: 'MA000801',
  conversationId: 4,
  senderId: 9,
  senderName: '李敏',
  senderPosition: '工程师',
  content: '窗口确定了吗？',
  sentAt: '2026-12-28T11:59:00+08:00',
} satisfies Schemas['Message']
const sent = {
  id: 802,
  code: 'MA000802',
  conversationId: 4,
  senderId: 8,
  senderName: '我',
  content: '收到',
  sentAt: '2026-12-28T12:00:00+08:00',
} satisfies Schemas['Message']

function mountComposer(props: { conversation?: Schemas['ConversationDetail']; quote?: Schemas['Message'] | null } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const auth = useAuth()
  auth.$patch({ token: 'token-a', user })
  return mount(MessageComposer, {
    props: { conversation, quote: null, ...props },
    global: { plugins: [pinia] },
  })
}

beforeEach(() => {
  sendMessage.mockReset()
  sendMessage.mockResolvedValue({ message: sent, deduplicated: false })
  sessionStorage.clear()
})

afterEach(() => {
  document.body.innerHTML = ''
})

describe('MessageComposer', () => {
  it('offers active members except the current user and sends mentions and a quote', async () => {
    const wrapper = mountComposer({ quote })
    const textarea = wrapper.get('textarea')
    await textarea.setValue('@')
    await textarea.trigger('input')
    expect(wrapper.find('[role=listbox]').exists()).toBe(true)
    expect(wrapper.findAll('[role=option]')).toHaveLength(1)
    expect(wrapper.get('[role=option]').text()).toContain('李敏 · 工程师')
    await wrapper.get('[role=option]').trigger('click')
    expect((textarea.element as HTMLTextAreaElement).value).toBe('@李敏 ')

    await textarea.setValue('收到 @李敏 ')
    await textarea.trigger('keydown', { key: 'Enter', ctrlKey: true })
    await flushPromises()
    expect(sendMessage).toHaveBeenCalledWith(
      'token-a',
      4,
      { content: '收到 @李敏', replyToMessageId: 801, mentionedUserIds: [9] },
      'generated-key',
    )
    expect(wrapper.emitted('sent')?.[0]).toEqual([sent])
    expect(wrapper.emitted('clearQuote')).toHaveLength(1)
  })

  it('keeps the draft and reuses its idempotency key when retrying', async () => {
    sendMessage.mockRejectedValueOnce(new Error('network down'))
    const wrapper = mountComposer()
    const textarea = wrapper.get('textarea')
    await textarea.setValue('保留这段内容')
    await textarea.trigger('keydown', { key: 'Enter', metaKey: true })
    await flushPromises()
    expect(wrapper.get('[role=alert]').text()).toContain('发送失败')
    expect((textarea.element as HTMLTextAreaElement).value).toBe('保留这段内容')
    await wrapper.get('[role=alert] button').trigger('click')
    await flushPromises()
    expect(sendMessage).toHaveBeenNthCalledWith(1, 'token-a', 4, { content: '保留这段内容' }, 'generated-key')
    expect(sendMessage).toHaveBeenNthCalledWith(2, 'token-a', 4, { content: '保留这段内容' }, 'generated-key')
  })

  it('keeps separate in-memory drafts for each conversation', async () => {
    const wrapper = mountComposer()
    const textarea = wrapper.get('textarea')
    await textarea.setValue('会话四草稿')
    const other = { ...conversation, id: 5, code: 'C005', name: '另一个群' }
    await wrapper.setProps({ conversation: other })
    expect((textarea.element as HTMLTextAreaElement).value).toBe('')
    await textarea.setValue('会话五草稿')
    await wrapper.setProps({ conversation })
    expect((textarea.element as HTMLTextAreaElement).value).toBe('会话四草稿')
  })
})
