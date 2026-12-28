import type { components } from './generated'

type Schemas = components['schemas']
type Item = Pick<Schemas['WorkbenchEventSummary'], 'itemType' | 'itemId'>

export function contextFor(item: Item): Schemas['AgentContextRef'] {
  return { type: item.itemType === 'event' ? 'EVENT' : 'QUESTION', id: item.itemId }
}
