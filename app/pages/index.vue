<script setup lang="ts">
import { ref } from 'vue'
import { usePeople } from '~/composables/usePeople'

const { findByNameOrId } = usePeople()
const query = ref('')
const error = ref('')
const router = useRouter()

// заглушка: сохраняем id в localStorage и идём на дашборд
function login() {
  error.value = ''
  const person = findByNameOrId(query.value)
  if (!person) {
    error.value = 'Такого участника нет. Проверьте имя или id.'
    return
  }
  if (import.meta.client) {
    localStorage.setItem('kusok.currentUserId', person.id)
  }
  router.push('/gathering')
}
</script>

<template>
  <div class="container">
    <div class="header">
      <h1>Кусок</h1>
    </div>
    <div class="card" style="max-width: 420px; margin: 40px auto;">
      <p class="muted" style="margin-top: 0;">Войдите, чтобы участвовать в сборе.</p>
      <input
        v-model="query"
        class="input"
        placeholder="Имя или id, например: Аня или anya"
        @keydown.enter="login"
      />
      <p v-if="error" class="badge badge-danger" style="margin: 10px 0 0;">{{ error }}</p>
      <button class="btn btn-primary" style="width: 100%; margin-top: 12px;" @click="login">
        Войти
      </button>
      <p class="muted" style="margin-top: 12px;">
        Новые участники — в следующей версии. Пока входите под существующими.
      </p>
    </div>
  </div>
</template>