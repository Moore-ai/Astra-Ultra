import { expect, it } from 'vitest'
import { contextFor } from './context'
import type { components } from './generated'

it('keeps the selected question id when building @this', () => {
  expect(contextFor({ itemType: 'question', itemId: 7 })).toEqual({ type: 'QUESTION', id: 7 })
  expect(contextFor({ itemType: 'event', itemId: 3 })).toEqual({ type: 'EVENT', id: 3 })
})

it('narrows a replayed approval by event type', () => {
  const approval = (event: components['schemas']['AgentTraceEvent']) =>
    event.type === 'approval_required' ? event.payload.approvalId : undefined
  expect(approval({
    runId: 2, seq: 4, type: 'approval_required', createdAt: '2026-12-28T10:00:00+08:00',
    payload: { toolName: 'create_task', toolCallId: 3, approvalId: 9, summary: '复查',
      expiresAt: '2026-12-28T10:10:00+08:00' }
  })).toBe(9)
})
