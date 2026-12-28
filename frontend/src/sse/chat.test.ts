import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchEventSource } from '@microsoft/fetch-event-source'
import { startChatStream } from './chat'

vi.mock('@microsoft/fetch-event-source', () => ({ fetchEventSource: vi.fn() }))

const source = vi.mocked(fetchEventSource)
const response = (status = 200) => new Response(null, { status, headers: { 'content-type': 'text/event-stream' } })

const payload = {
  conversationId: 4,
  messageId: 803,
  senderId: 8,
  sentAt: '2026-11-03T11:19:00+08:00',
}

describe('chat SSE client', () => {
  afterEach(() => {
    source.mockReset()
    vi.useRealTimers()
  })

  it('authenticates the stream and parses supported notification events', async () => {
    let eventOptions: Parameters<typeof fetchEventSource>[1] | undefined
    source.mockImplementation(async (_input, options) => {
      eventOptions = options
      await options.onopen?.(response())
      options.onmessage?.({ event: 'message.created', data: JSON.stringify(payload), id: '', retry: undefined })
    })
    const onEvent = vi.fn()
    const stream = startChatStream('jwt-token', { onEvent })

    await Promise.resolve()
    expect(eventOptions?.headers).toMatchObject({ Authorization: 'Bearer jwt-token', Accept: 'text/event-stream' })
    expect(onEvent).toHaveBeenCalledWith({ type: 'message.created', payload })
    stream.close()
  })

  it('ignores malformed and unsupported frames without killing the stream', async () => {
    source.mockImplementation(async (_input, options) => {
      await options.onopen?.(response())
      options.onmessage?.({ event: 'message.created', data: '{bad json', id: '', retry: undefined })
      options.onmessage?.({ event: 'unknown', data: JSON.stringify(payload), id: '', retry: undefined })
    })
    const onEvent = vi.fn()
    const stream = startChatStream('jwt-token', { onEvent })

    await Promise.resolve()
    expect(onEvent).not.toHaveBeenCalled()
    stream.close()
  })

  it('reconnects after a clean close and reports the recovery boundary', async () => {
    vi.useFakeTimers()
    let attempts = 0
    source.mockImplementation(async (_input, options) => {
      attempts += 1
      await options.onopen?.(response())
      if (attempts === 1) options.onclose?.()
    })
    const onReconnect = vi.fn()
    const stream = startChatStream('jwt-token', { onReconnect })

    await vi.advanceTimersByTimeAsync(1)
    expect(attempts).toBe(1)
    await vi.advanceTimersByTimeAsync(1_000)
    expect(attempts).toBe(2)
    expect(onReconnect).toHaveBeenCalledTimes(1)
    stream.close()
  })
})
