<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { usePeople } from '~/composables/usePeople'

const { findById } = usePeople()
const router = useRouter()
const currentUser = ref<{ id: string; name: string } | null>(null)
const activeTab = ref<'mine' | 'all'>('all')

onMounted(() => {
  const id = localStorage.getItem('kusok.currentUserId')
  if (!id) {
    router.push('/')
    return
  }
  const person = findById(id)
  if (!person) {
    router.push('/')
    return
  }
  currentUser.value = person
})

function logout() {
  localStorage.removeItem('kusok.currentUserId')
  router.push('/')
}

const switchUser = ref('')
function switchTo() {
  const id = switchUser.value.trim()
  if (!id) return
  localStorage.setItem('kusok.currentUserId', id)
  router.go(0)
}
</script>

<template>
  <div v-if="currentUser" class="container">
    <div class="header">
      <h1>Кусок</h1>
      <div style="display: flex; align-items: center; gap: 8px;">
        <span class="muted">Вы: {{ currentUser.name }}</span>
        <button class="btn" @click="logout">Выйти</button>
      </div>
    </div>

    <!-- переключатель для созвона -->
    <div class="card" style="margin-bottom: 12px;">
      <div style="display: flex; gap: 8px; align-items: center; flex-wrap: wrap;">
        <span class="muted">Быстро переключиться:</span>
        <input v-model="switchUser" class="input" placeholder="id, например: anya" style="max-width: 220px;" />
        <button class="btn" @click="switchTo">Перейти</button>
      </div>
    </div>

    <!-- виртуальные часы (заглушка) -->
    <div class="card" style="margin-bottom: 12px;">
      <span class="muted">До дедлайна: 2 ч 00 мин</span>
    </div>

    <div class="tabs">
      <button class="tab" :class="{ active: activeTab === 'mine' }" @click="activeTab = 'mine'">
        Мои куски
      </button>
      <button class="tab" :class="{ active: activeTab === 'all' }" @click="activeTab = 'all'">
        Все пиццы
      </button>
    </div>

    <div v-if="activeTab === 'all'">
      <button class="btn btn-primary" style="margin-bottom: 12px;">Добавить пиццу</button>

      <!-- статичная карточка пиццы для проверки вида -->
      <div class="card" style="margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <strong>Пепперони + Маргарита</strong>
          <span class="badge badge-warn">Недобор 5/6</span>
        </div>
        <div class="half-label">Пепперони</div>
        <div class="slices">
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice">3</div>
          <div class="slice">4</div>
        </div>
        <div class="half-label">Маргарита</div>
        <div class="slices">
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice">2</div>
          <div class="slice">3</div>
          <div class="slice">4</div>
        </div>
      </div>

      <div class="card" style="margin-bottom: 12px;">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <strong>Четыре сыра</strong>
          <span class="badge badge-ok">Добор 6/6</span>
        </div>
        <div class="half-label">Целая пицца</div>
        <div class="slices">
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice" style="background: var(--ok-bg); border-color: var(--ok);">✓</div>
          <div class="slice">7</div>
          <div class="slice">8</div>
        </div>
      </div>
    </div>

    <div v-else>
      <p class="muted">Здесь будут только пиццы, где вы забронировали куски.</p>
    </div>
  </div>
</template>