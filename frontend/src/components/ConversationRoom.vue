<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { conversationName } from '../utils/conversationName'
import { useRouter } from 'vue-router'
import { useAuth, roleNames } from '../stores/auth'
import { ApiError } from '../api/client'
import type { components } from '../api/generated'
import { conversationDetail } from '../api/conversation'
import AppIcon from './AppIcon.vue'
import MessageHistory from './MessageHistory.vue'
import MessageComposer from './MessageComposer.vue'
import ProfileCard from './ProfileCard.vue'
import RelatedQuestions from './RelatedQuestions.vue'
import { useAgentEntry } from '../composables/agentEntry'

type S = components['schemas']
const props = defineProps<{
  id: number
  backQuery: Record<string, string | number>
  anchorId?: number
  embedded?: boolean
}>()
const { summarize } = useAgentEntry()
const emit = defineEmits<{
  updated: []
  sent: [message: S['Message']]
  forbidden: []
  name: [id: number, name: string]
}>()
const auth = useAuth()
const router = useRouter()
const conversation = shallowRef<S['ConversationDetail']>()
const title = computed(() => (conversation.value ? conversationName(conversation.value, auth.user?.id) : ''))
watch(title, (name) => emit('name', props.id, name))
const failure = ref('')
const info = ref(false)
const infoButton = ref<HTMLButtonElement>()
const panel = ref<HTMLElement>()
const profile = ref<number>()
const history = ref<{ append: (message: S['Message']) => void }>()
const quotes = inject('messageQuotes', ref<Record<number, S['Message']>>({}))
let controller: AbortController | undefined

function deny(scope: 'stream' | 'conversation') {
  conversation.value = undefined
  delete quotes.value[props.id]
  info.value = false
  profile.value = undefined
  failure.value = '当前账号无权查看此会话。'
  if (scope === 'stream') emit('forbidden')
}

async function load() {
  controller?.abort()
  controller = new AbortController()
  const { signal } = controller
  const token = auth.token
  conversation.value = undefined
  failure.value = ''
  info.value = false
  profile.value = undefined
  try {
    const data = await conversationDetail(token, props.id, signal)
    if (!signal.aborted && auth.token === token) conversation.value = data
  } catch (error) {
    if (signal.aborted || token !== auth.token) return
    const status = error instanceof ApiError ? error.status : 0
    if (status === 401) {
      auth.clear()
      await router.replace({ name: 'login', query: { reason: 'expired' } })
    } else failure.value = [403, 404].includes(status) ? '该会话不存在或你无权查看' : '会话信息加载失败'
  }
}
watch(() => props.id, load, { immediate: true })

async function toggle() {
  info.value = !info.value
  await nextTick()
  if (info.value) panel.value?.focus()
  else infoButton.value?.focus()
}
function outside(e: Event) {
  // 重试时按钮可能已经被加载状态替换，事件路径仍保留原来所属的面板。
  const path = e.composedPath()
  if (
    info.value &&
    panel.value &&
    !path.includes(panel.value) &&
    infoButton.value &&
    !path.includes(infoButton.value)
  )
    void toggle()
}
function sent(message: S['Message']) {
  if (message.conversationId === props.id) history.value?.append(message)
  emit('sent', message)
}
onMounted(() => document.addEventListener('click', outside))
onBeforeUnmount(() => {
  controller?.abort()
  document.removeEventListener('click', outside)
})
</script>

<template>
  <section class="room" aria-label="当前会话">
    <header>
      <RouterLink
        v-if="!embedded"
        class="back"
        :to="{ path: '/messages', query: backQuery }"
        aria-label="返回会话列表"
        ><AppIcon name="arrow"
      /></RouterLink>
      <template v-if="conversation">
        <span class="avatar" :class="{ direct: conversation.type === 'DIRECT' }" aria-hidden="true">{{
          title.slice(0, 1)
        }}</span>
        <h2 :title="title">{{ title }}</h2>
        <small>{{
          conversation.type === 'GROUP' ? '群聊 · ' + conversation.members.length + ' 人' : '单聊'
        }}</small>
        <button v-if="!embedded" class="agent-entry" @click="summarize({ ...conversation, name: title })">
          <AppIcon name="spark" />AI 总结
        </button>
        <button
          ref="infoButton"
          class="secondary"
          aria-label="会话信息"
          :aria-expanded="info"
          @click="toggle"
        >
          会话信息
        </button>
      </template>
      <h2 v-else>会话</h2>
    </header>
    <div v-if="failure" role="alert" class="center-state">
      <AppIcon name="alert" class="state-icon" />
      <p>{{ failure }}</p>
      <button class="secondary" @click="load">重试</button>
    </div>
    <template v-else-if="conversation">
      <MessageHistory
        :key="id"
        ref="history"
        :conversation-id="id"
        :anchor-id="anchorId"
        @quote="quotes[id] = $event"
        @profile="profile = $event"
        @updated="emit('updated')"
        @forbidden="deny"
      />
      <MessageComposer
        :key="id"
        :conversation="conversation"
        :quote="quotes[id] ?? null"
        @clear-quote="delete quotes[id]"
        @sent="sent"
      />
      <div
        v-if="info"
        ref="panel"
        tabindex="-1"
        role="dialog"
        aria-label="会话成员与事项"
        @keydown.esc.stop="toggle"
      >
        <div class="title">
          <h2>会话信息</h2>
          <button aria-label="关闭会话信息" @click="toggle">×</button>
        </div>
        <p>
          {{ conversation.type === 'GROUP' ? '群聊' : '单聊' }} · {{ conversation.members.length }} 人 ·
          {{ conversation.visibleMessageCount }} 条可见消息
        </p>
        <strong>成员</strong>
        <ul>
          <li
            v-for="member in conversation.members"
            :key="member.id"
            :title="member.name + ' · ' + member.position"
          >
            <b>{{ member.name.slice(0, 1) }}</b
            >{{ member.name }}
            <small>{{ member.departmentName }} · {{ roleNames[member.role] }}</small>
          </li>
        </ul>
        <RelatedQuestions :conversation-id="id" />
        <small>仅显示你有权查看的成员与消息。</small>
      </div>
      <ProfileCard v-if="profile" :user-id="profile" @close="profile = undefined" />
    </template>
    <p v-else role="status" class="center-state">正在加载会话…</p>
  </section>
</template>

<style scoped>
.avatar {
  display: grid;
  place-items: center;
  width: var(--size-avatar-md);
  height: var(--size-avatar-md);
  flex: none;
  border-radius: var(--radius-md);
  background: var(--color-avatar-teal);
  color: var(--color-text-inverse);
}
.avatar.direct {
  background: var(--color-avatar-blue);
  border-radius: 50%;
}
.room {
  display: flex;
  flex-direction: column;
  position: relative;
  min-height: 0;
  min-width: 0;
  background: var(--color-bg-card);
}
header,
.title,
li {
  display: flex;
  align-items: center;
  gap: var(--space-10);
}
header {
  padding: 0 var(--space-16);
  min-height: 60px;
  border-bottom: 1px solid var(--color-border-default);
}
h2 {
  font-size: var(--font-size-15);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
header button,
.title button,
li small {
  margin-left: auto;
  flex: none;
}
header .agent-entry + button {
  margin-left: 0;
}
.back {
  display: none;
}
small,
p {
  color: var(--color-text-tertiary);
  font-size: var(--font-size-12);
}
header small {
  flex: none;
}
[role='dialog'] {
  position: absolute;
  z-index: var(--z-index-dropdown);
  top: 54px;
  right: var(--space-14);
  width: min(var(--layout-history-max-width), 94%);
  max-height: calc(100% - 76px);
  overflow: auto;
  padding: var(--space-14);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  background: var(--color-bg-card);
  box-shadow: var(--shadow-pop);
  outline: none;
}
.title button {
  font-size: var(--font-size-20);
  width: 28px;
  height: 28px;
}
[role='dialog'] p {
  margin: var(--space-8) 0 var(--space-16);
}
ul {
  padding: 0;
  margin: var(--space-10) 0;
  list-style: none;
  max-height: 220px;
  overflow: auto;
}
li {
  padding: var(--space-6) 0;
  font-size: var(--font-size-13);
  overflow-wrap: anywhere;
}
li b {
  display: grid;
  place-items: center;
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--color-brand-primary-soft);
  color: var(--color-brand-primary);
}
@media (max-width: 767px) {
  .back {
    display: inline-flex;
    transform: rotate(180deg);
  }
  header small {
    display: none;
  }
}
</style>
