import type { components } from '../api/generated'

type Schemas = components['schemas']
type Conversation = Schemas['ConversationSummary'] | Schemas['ConversationDetail']

// Legacy direct summaries can be unnamed. Neither the conversation code
// nor the last sender identifies the other participant.
export function conversationName(room: Conversation, viewerId?: number): string {
  const name = room.name.trim()
  if (name) return name
  if (room.type === 'DIRECT' && 'members' in room && viewerId !== undefined) {
    const peers = room.members.filter((member) => member.id !== viewerId)
    const peer = peers.length === 1 ? peers[0] : undefined
    if (peer?.name.trim()) return peer.name.trim()
  }
  if (room.type === 'DIRECT') return '单聊'
  return '群聊 · ' + (room.code.trim() || '#' + room.id)
}
