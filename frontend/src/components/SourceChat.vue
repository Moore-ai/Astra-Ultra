<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ConversationRoom from './ConversationRoom.vue'

const props = withDefaults(
  defineProps<{
    id: number
    anchorId?: number
    backQuery?: Record<string, string | number>
  }>(),
  { backQuery: () => ({}) },
)

const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const closeButton = ref<HTMLButtonElement>()
let previousFocus: Element | null = null

function close() {
  const element = dialog.value
  if (element?.open) {
    try {
      element.close()
    } catch {
      element.removeAttribute('open')
    }
  }
  if (previousFocus instanceof HTMLElement) previousFocus.focus()
  emit('close')
}

function onDialogClick(event: MouseEvent) {
  if (event.target === event.currentTarget) close()
}

onMounted(() => {
  previousFocus = document.activeElement
  const element = dialog.value
  if (element) {
    try {
      if (typeof element.showModal === 'function') element.showModal()
      else element.setAttribute('open', '')
    } catch {
      element.setAttribute('open', '')
    }
  }
  closeButton.value?.focus()
})

onBeforeUnmount(() => {
  dialog.value?.close?.()
})
</script>

<template>
  <dialog
    ref="dialog"
    class="source-chat"
    aria-label="会话弹窗"
    @cancel.prevent="close"
    @keydown.esc.prevent="close"
    @click="onDialogClick"
  >
    <section class="dialog-card" @click.stop>
      <ConversationRoom embedded :id="props.id" :back-query="props.backQuery" :anchor-id="props.anchorId" />
      <footer>
        <button ref="closeButton" class="secondary" aria-label="关闭会话窗" @click="close">关闭</button>
      </footer>
    </section>
  </dialog>
</template>

<style scoped>
.source-chat {
  width: min(880px, calc(100% - 32px));
  max-height: min(940px, 92dvh);
  padding: 0;
  border: 0;
  border-radius: var(--radius-semantic-modal, 14px);
  background: transparent;
  box-shadow: var(--shadow-modal);
  color: var(--color-text-primary);
  overflow: hidden;
}
.source-chat::backdrop {
  background: var(--color-overlay-mask, rgba(15, 23, 42, 0.42));
}
.dialog-card {
  display: flex;
  flex-direction: column;
  height: min(940px, 92dvh);
  max-height: 92dvh;
  overflow: hidden;
  background: var(--color-bg-card);
}
.dialog-card :deep(.room) {
  min-height: 0;
  flex: 1;
}
footer {
  display: flex;
  justify-content: flex-end;
  flex: none;
  padding: var(--space-10) var(--space-16);
  border-top: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
}
@media (max-width: 767px) {
  .source-chat {
    width: 100%;
    max-width: 100%;
    max-height: 100dvh;
    border-radius: 0;
  }
  .dialog-card {
    height: 100dvh;
    max-height: 100dvh;
  }
}
</style>
