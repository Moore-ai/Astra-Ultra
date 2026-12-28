import { authHeaders, request, isRecord } from './client'
import type { components, operations } from './generated'

type S = components['schemas']
type Questions = S['ConversationQuestionPage']
export const questionLabels = {
  UNCLAIMED: '待认领',
  OPEN: '待回复',
  REPLIED: '已回复 · 待确认',
  CONFIRMED: '已确认收到',
  RESOLVED: '已解决',
  REOPENED: '重新处理中',
  PARTIAL: '部分恢复 · 待验证',
} satisfies Record<S['QuestionStatus'], string>

export function listConversationQuestions(
  token: string,
  conversationId: number,
  params: operations['listConversationQuestions']['parameters']['query'],
  signal: AbortSignal,
) {
  return request<Questions>(
    {
      url: `/workbench/conversations/${conversationId}/questions`,
      params,
      signal,
      headers: authHeaders(token),
    },
    (data): data is Questions =>
      isRecord(data) &&
      Number.isSafeInteger(data.page) &&
      Number.isSafeInteger(data.pageSize) &&
      Number.isSafeInteger(data.total) &&
      Array.isArray(data.items) &&
      data.items.every(
        (item) =>
          isRecord(item) &&
          Number.isSafeInteger(item.id) &&
          typeof item.title === 'string' &&
          typeof item.code === 'string' &&
          typeof item.status === 'string' &&
          Object.prototype.hasOwnProperty.call(questionLabels, item.status) &&
          (item.eventId === null || Number.isSafeInteger(item.eventId)) &&
          Array.isArray(item.replyMessageIds) &&
          item.replyMessageIds.every(Number.isSafeInteger),
      ),
  )
}
