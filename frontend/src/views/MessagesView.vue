<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { api, ApiError, type ConversationPage } from '../api/client'
import { useAuth } from '../stores/auth'
import AppIcon from '../components/AppIcon.vue'

const auth = useAuth()
const route = useRoute()
const router = useRouter()
const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isSafeInteger(value) && value > 0 ? value : 1
})
const pageQuery = computed(() => (page.value === 1 ? {} : { page: page.value }))
const result = ref<ConversationPage>()
const failure = ref('')
const busy = ref(false)
const selected = computed(() => {
  const rows = result.value?.items
  const cid = route.query.cid
  return cid == null ? rows?.[0] : rows?.find((row) => String(row.id) === cid || row.code === cid)
})

let request: AbortController | undefined
async function load() {
  request?.abort()
  request = new AbortController()
  const { signal } = request
  const token = auth.token
  busy.value = true
  failure.value = ''
  result.value = undefined
  try {
    const data = await api.conversations(token, { page: page.value, pageSize: 20 }, signal)
    if (signal.aborted || token !== auth.token) return
    if (!data.items.length && page.value > 1) {
      await router.replace('/messages')
      return
    }
    result.value = data
  } catch (error) {
    if (signal.aborted || token !== auth.token) return
    if (error instanceof ApiError && error.status === 401) {
      auth.clear()
      await router.replace({ name: 'login', query: { reason: 'expired' } })
    } else if (error instanceof ApiError && error.status === 403) {
      failure.value = '当前账号无权查看会话。'
    } else failure.value = '会话加载失败，请稍后重试。'
  } finally {
    if (!signal.aborted) busy.value = false
  }
}
watch(page, load, { immediate: true })
onBeforeUnmount(() => request?.abort())

function turn(offset: number) {
  const next = page.value + offset
  router.replace({ path: '/messages', query: next > 1 ? { page: next } : {} })
}
function timeLabel(value: string) {
  const date = dayjs(value)
  return date.format(date.isSame(dayjs(), 'day') ? 'HH:mm' : 'MM-DD')
}
</script>

<template>
  <section v-if="failure" role="alert" class="center-state">
    <AppIcon class="state-icon" name="alert" />
    <h1>{{ failure }}</h1>
    <button class="primary" @click="load">重试</button>
  </section>
  <section v-else-if="!busy && !result?.items.length" role="status" class="center-state">
    <AppIcon class="state-icon" name="messages" />
    <h1>还没有可访问的会话</h1>
    <p>当你加入群聊或收到单聊后，会话会显示在这里。</p>
  </section>
  <div v-else class="messages" :class="{ detail: route.query.cid != null }" :aria-busy="busy">
    <section class="list" aria-label="会话列表">
      <header>
        <h1>消息</h1>
        <small v-if="result">{{ result.total }} 个会话</small>
      </header>
      <div v-if="busy" role="status" aria-label="正在加载会话">
        <div v-for="i in 5" :key="i" class="skeleton" />
      </div>
      <div v-else-if="result" class="rows">
        <button
          v-for="entry in result.items"
          :key="entry.id"
          :aria-pressed="entry.id === selected?.id"
          @click="router.replace({ path: '/messages', query: { ...pageQuery, cid: entry.id } })"
        >
          <span class="picture" :class="{ direct: entry.type === 'DIRECT' }">{{
            entry.name.slice(0, 1)
          }}</span>
          <span class="summary">
            <span>
              <strong>{{ entry.name }}</strong>
              <time v-if="entry.lastMessage" :datetime="entry.lastMessage.sentAt">{{
                timeLabel(entry.lastMessage.sentAt)
              }}</time>
            </span>
            <span>
              <small v-if="entry.lastMessage"
                >{{ entry.lastMessage.senderId === auth.user?.id ? '我：' : ''
                }}{{ entry.lastMessage.contentPreview }}</small
              >
              <small v-else>还没有消息</small>
              <b v-if="entry.hasMention">@我</b>
            </span>
          </span>
        </button>
      </div>
      <footer v-if="result && result.total > result.pageSize">
        <button class="secondary" :disabled="page === 1" @click="turn(-1)">上一页</button>
        <small>{{ result.page }} / {{ Math.ceil(result.total / result.pageSize) }}</small>
        <button class="secondary" :disabled="result.page * result.pageSize >= result.total" @click="turn(1)">
          下一页
        </button>
      </footer>
    </section>
    <section v-if="busy" class="preview" aria-hidden="true">
      <div v-for="i in 5" :key="i" class="skeleton" />
    </section>
    <section v-else-if="selected" class="preview" aria-label="会话预览">
      <header>
        <RouterLink class="back" :to="{ path: '/messages', query: pageQuery }" aria-label="返回会话列表"
          ><AppIcon name="arrow"
        /></RouterLink>
        <h2>{{ selected.name }}</h2>
        <small>{{ selected.type === 'GROUP' ? selected.memberCount + ' 人' : '单聊' }}</small>
      </header>
      <div v-if="selected.lastMessage" class="latest">
        <p>最近一条消息</p>
        <strong>{{ selected.lastMessage.senderName }}</strong>
        <time :datetime="selected.lastMessage.sentAt">{{
          dayjs(selected.lastMessage.sentAt).format('MM-DD HH:mm')
        }}</time>
        <blockquote>{{ selected.lastMessage.contentPreview }}</blockquote>
      </div>
      <div v-else class="center-state">
        <AppIcon name="messages" class="state-icon" />
        <p>还没有消息</p>
      </div>
    </section>
    <section v-else class="center-state">
      <AppIcon name="search" class="state-icon" />
      <h2>当前列表中未找到该会话</h2>
      <RouterLink class="secondary" to="/messages">返回消息首页</RouterLink>
    </section>
  </div>
</template>

<style scoped>
.messages {
  height: 100%;
  display: grid;
  grid-template-columns: var(--layout-msg-list-max) minmax(0, 1fr);
}
.list,
.preview {
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.list {
  background: var(--color-bg-side);
  border-right: 1px solid var(--color-border-default);
}
header,
footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-14);
  gap: var(--space-8);
  border-bottom: 1px solid var(--color-border-default);
}
h1 {
  font-size: var(--font-size-16);
}
h2,
.summary strong,
.summary small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
small,
time,
.latest p {
  color: var(--color-text-tertiary);
  flex: none;
  font-size: var(--font-size-12);
}
time {
  font-variant-numeric: tabular-nums;
}
.rows {
  flex: 1;
  overflow: auto;
  padding: var(--space-6);
}
.rows button {
  padding: var(--space-8);
  width: 100%;
  min-height: 60px;
  text-align: left;
  gap: var(--space-10);
}
.rows button:hover {
  background: var(--color-bg-hover-row);
}
.rows button[aria-pressed='true'] {
  background: var(--color-bg-selected);
}
.picture {
  background: var(--color-avatar-teal);
  border-radius: var(--radius-md);
  color: var(--color-text-inverse);
  width: var(--size-avatar-md);
  height: var(--size-avatar-md);
  display: grid;
  place-items: center;
  flex: none;
}
.picture.direct {
  border-radius: 50%;
  background: var(--color-avatar-blue);
}
.summary {
  min-width: 0;
  flex: 1;
  font-size: var(--font-size-13-5);
}
.summary > span {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--space-6);
}
.summary small {
  flex: 0 1 auto;
}
.summary b {
  color: var(--color-badge-count-fg);
  background: var(--color-badge-count-bg);
  border-radius: var(--radius-pill);
  padding: 0 var(--space-6);
  font-size: var(--font-size-11);
  white-space: nowrap;
}
footer {
  border-top: 1px solid var(--color-border-default);
  border-bottom: none;
  padding: var(--space-10);
}
footer button {
  padding: 0 var(--space-10);
}
.preview header {
  justify-content: flex-start;
  padding-inline: var(--space-20);
}
.latest {
  padding: var(--space-24);
  overflow: auto;
  overflow-wrap: anywhere;
}
.latest p {
  text-align: center;
  margin-bottom: var(--space-32);
}
.latest time {
  margin-left: var(--space-10);
}
blockquote {
  margin: var(--space-8) 0;
  padding: var(--space-12);
  width: fit-content;
  max-width: min(90%, var(--layout-reading-max));
  background: var(--color-message-other-bg);
  border-radius: var(--radius-lg);
  white-space: pre-wrap;
}
.skeleton {
  margin: var(--space-16);
  height: 40px;
  border-radius: var(--radius-sm);
  background: var(--color-bg-skeleton);
}
.preview .skeleton:not(:first-child) {
  width: 45%;
}
.preview .skeleton:nth-child(odd) {
  align-self: flex-end;
}
.back {
  display: none;
}
@media (max-width: 1279px) {
  .messages {
    grid-template-columns: var(--layout-msg-list-min) minmax(0, 1fr);
  }
}
@media (max-width: 767px) {
  .messages {
    grid-template-columns: 100%;
  }
  .messages.detail .list,
  .messages:not(.detail) > section:not(.list) {
    display: none;
  }
  .back {
    display: inline-flex;
    transform: rotate(180deg);
    width: 40px;
    height: 40px;
  }
}
</style>
