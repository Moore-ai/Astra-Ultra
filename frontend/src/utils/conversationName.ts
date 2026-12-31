import type { components } from '../api/generated'

type Schemas = components['schemas']
type Conversation = Schemas['ConversationSummary'] | Schemas['ConversationDetail']

// Core creates direct rooms with an empty name. A summary has no member
// identities, and the last sender might be the signed-in user.
export function conversationName(room: Conversation, viewerId?: number): string {
  const name = room.name.trim()
  if (name) return name
  if (room.type === 'DIRECT' && 'members' in room && viewerId !== undefined) {
    const peers = room.members.filter((member) => member.id !== viewerId)
    const peer = peers.length === 1 ? peers[0] : undefined
    if (peer?.name.trim()) return peer.name.trim()
  }
  const code = room.code.trim() || '#' + room.id
  return (room.type === 'DIRECT' ? '单聊 · ' : '群聊 · ') + code
}
