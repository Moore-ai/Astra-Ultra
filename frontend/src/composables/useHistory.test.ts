import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { useHistory } from './useHistory'
import { listMessages, type Message, type MessagePage } from '../api/history'
import { startChatStream } from '../sse/chat'
import { ApiError } from '../api/client'

vi.mock('../api/history', () => ({ listMessages: vi.fn(), getMessageContext: vi.fn() }))
vi.mock('../sse/chat', () => ({ startChatStream: vi.fn() }))
const row = (id: number) =>
  ({
    id,
    code: 'M' + id,
    conversationId: 4,
    senderId: 7,
    senderName: '值班员',
    content: '进展' + id,
    sentAt: '2026-12-28T10:00:00Z',
  }) satisfies Message
const page = (ids: number[], hasMore = false) =>
  ({ items: ids.map(row), hasMore, nextAfterId: ids[ids.length - 1] ?? null }) satisfies MessagePage
const list = vi.mocked(listMessages)
const stream = vi.mocked(startChatStream)
let scope = effectScope()
beforeEach(() => {
  vi.resetAllMocks()
  scope = effectScope()
  stream.mockReturnValue({ close: vi.fn(), done: Promise.resolve() })
})
afterEach(() => scope.stop())

it('clears cached history and cancels recovery on a permission denial', async () => {
  const denied = vi.fn()
  list.mockResolvedValueOnce(page([11])).mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN'))
  const h = scope.run(() => useHistory(4, { token:'test',onForbidden:denied }))!
  await vi.waitFor(()=>expect(h.messages.value.length).toBe(1))
  await h.loadNewer()
  expect(denied).toHaveBeenCalledOnce()
  expect(h.messages.value).toEqual([])
  expect(stream.mock.results[0].value.close).toHaveBeenCalledOnce()
  expect(h.connected.value).toBe(false)
})

it('does not skip intervening messages when a send completes before a reconnect', async () => {
  const h = scope.run(() => useHistory(4, { token: 'test', autoStart: false }))!
  list
    .mockResolvedValueOnce(page([1]))
    .mockResolvedValueOnce(page([2, 3], true))
    .mockResolvedValueOnce(page([4]))
  await h.load()
  h.append(row(4))
  await h.loadNewer()
  expect(list.mock.calls.map((call) => call[2]?.afterId)).toEqual([undefined, 1, 3])
  expect(h.messages.value.map((m) => m.id)).toEqual([1, 2, 3, 4])
})
it('recovers the first notification in an empty room, and closes the stream on disposal', async () => {
  const updated = vi.fn()
  list.mockResolvedValueOnce(page([])).mockResolvedValueOnce(page([9]))
  const h = scope.run(() => useHistory(4, { token: 'test', onUpdated: updated }))!
  await vi.waitFor(() => expect(h.loading.value).toBe(false))
  stream.mock.calls[0][1].onEvent?.({
    type: 'message.created',
    payload: { conversationId: 4, messageId: 9, senderId: 2, sentAt: row(9).sentAt },
  })
  await vi.waitFor(() => expect(h.messages.value).toEqual([row(9)]), { timeout: 400 })
  expect(updated).toHaveBeenCalledWith(4)
  scope.stop()
  expect(stream.mock.results[0].value.close).toHaveBeenCalledOnce()
})
it('discards late responses when the session switches and prevents non-advancing loops', async () => {
  const token = ref('previous')
  let resolve!: (page: MessagePage) => void
  list
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done
      }),
    )
    .mockResolvedValueOnce(page([5]))
    .mockResolvedValueOnce(page([5], true))
  const h = scope.run(() => useHistory(4, { token }))!
  token.value = 'current'
  await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2), { timeout: 400 })
  resolve(page([8]))
  await h.loadNewer()
  expect(h.messages.value).toEqual([row(5)])
  expect(list).toHaveBeenCalledTimes(3)
  expect(h.error.value).toContain('同步失败')
})
