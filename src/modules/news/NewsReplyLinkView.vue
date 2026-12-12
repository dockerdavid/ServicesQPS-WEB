<script setup lang="ts">
/** Página del link personal del SMS: leer la noticia y responder, sin iniciar sesión. */
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { NewsServices } from './news.services';
import type { NewsReplyPage } from '../../interfaces/news/news.interface';

const TEXT = {
  es: { hi: 'Hola', reply: 'Tu respuesta', placeholder: 'Escribe aquí tu respuesta…', send: 'Enviar respuesta', sending: 'Enviando…', sent: 'Respuesta enviada a la oficina de QPS.', office: 'Oficina QPS', you: 'Tú', private: 'Solo la oficina ve lo que escribes.', gone: 'Este link ya no está disponible. Abre la app de QPS para ver las noticias.', network: 'No se pudo conectar. Revisa tu internet e inténtalo de nuevo.', many: 'Enviaste muchos mensajes seguidos. Inténtalo más tarde.', retry: 'Reintentar' },
  en: { hi: 'Hi', reply: 'Your reply', placeholder: 'Write your reply here…', send: 'Send reply', sending: 'Sending…', sent: 'Your reply was sent to the QPS office.', office: 'QPS Office', you: 'You', private: 'Only the office can see what you write.', gone: 'This link is no longer available. Open the QPS app to see the news.', network: 'Could not connect. Check your internet and try again.', many: 'You sent too many messages. Please try again later.', retry: 'Try again' },
};
const token = String(useRoute().params.token ?? '');
const page = ref<NewsReplyPage | null>(null);
const failed = ref<'gone' | 'network' | null>(null);
const message = ref('');
const busy = ref(false);
const sent = ref(false);
const sendError = ref<'network' | 'many' | null>(null);

const lang = computed<'es' | 'en'>(() => page.value?.language ?? (navigator.language?.startsWith('es') ? 'es' : 'en'));
const x = computed(() => TEXT[lang.value]);
const image = computed(() => {
  const url = page.value?.imageUrl;
  if (!url) return null;
  return /^https?:/i.test(url) ? url : `${String(import.meta.env.VITE_API_URL).replace(/\/$/, '')}${url}`;
});
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

const load = async () => {
  failed.value = null;
  try {
    page.value = await NewsServices.getReplyPage(token);
  } catch (e: any) {
    failed.value = e?.response ? 'gone' : 'network';
  }
};
onMounted(load);

const send = async () => {
  const text = message.value.trim();
  if (!text || busy.value || !page.value) return;
  busy.value = true;
  sent.value = false;
  sendError.value = null;
  try {
    page.value.messages = await NewsServices.sendReply(token, text);
    message.value = '';
    sent.value = true;
  } catch (e: any) {
    sendError.value = e?.response?.status === 429 ? 'many' : 'network';
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <main class="nr">
    <div class="nr__card">
      <p class="nr__brand">QPS · Last News</p>
      <template v-if="page">
        <h1>{{ page.title }}</h1>
        <p class="nr__date">{{ when(page.publishedAt) }}</p>
        <img v-if="image" :src="image" alt="" />
        <p class="nr__body">{{ page.body }}</p>

        <div v-if="page.messages.length" class="nr__thread">
          <div v-for="m in page.messages" :key="m.id" class="nr__msg" :class="{ 'nr__msg--me': !m.fromOffice }">
            <b>{{ m.fromOffice ? x.office : x.you }}</b>
            <span>{{ m.message }}</span>
            <small>{{ when(m.createdAt) }}</small>
          </div>
        </div>

        <form @submit.prevent="send">
          <label for="nr-text">{{ x.reply }} · {{ page.userName }}</label>
          <textarea id="nr-text" v-model="message" rows="4" maxlength="1000" :placeholder="x.placeholder" @input="sent = false" />
          <small class="nr__hint">{{ x.private }}</small>
          <p v-if="sendError" class="nr__err" role="alert">{{ x[sendError] }}</p>
          <p v-if="sent" class="nr__ok" role="status">✓ {{ x.sent }}</p>
          <button type="submit" :disabled="busy || !message.trim()">{{ busy ? x.sending : x.send }}</button>
        </form>
      </template>
      <template v-else-if="failed">
        <p>{{ x[failed] }}</p>
        <button v-if="failed === 'network'" type="button" @click="load">{{ x.retry }}</button>
      </template>
      <p v-else>…</p>
    </div>
  </main>
</template>

<style scoped>
.nr { min-height: 100dvh; padding: 16px; background: #f4f6f9; color: #1f2a37; font-family: 'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif; font-size: 16px; line-height: 1.5; }
.nr__card { max-width: 560px; margin: 0 auto; padding: 22px 20px; background: #fff; border-radius: 16px; border: 1px solid #e2e8f0; }
.nr__brand { margin: 0 0 10px; font-size: 13px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #8a6508; }
h1 { margin: 0; font-size: 24px; line-height: 1.2; font-weight: 600; color: #0f2a4a; }
.nr__date { margin: 4px 0 14px; font-size: 13px; color: #5b6b7c; }
img { display: block; max-width: 100%; margin: 0 auto 14px; border-radius: 12px; }
.nr__body { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 20px; }
.nr__thread { display: flex; flex-direction: column; gap: 10px; padding: 16px 0; border-top: 1px solid #e2e8f0; }
.nr__msg { align-self: flex-start; max-width: 88%; padding: 10px 14px; border-radius: 14px; background: #f2f4f7; }
.nr__msg--me { align-self: flex-end; background: #dbe7f5; }
.nr__msg b, .nr__msg small { display: block; font-size: 12px; color: #5b6b7c; }
.nr__msg span { white-space: pre-wrap; overflow-wrap: anywhere; }
form { display: flex; flex-direction: column; gap: 8px; padding-top: 16px; border-top: 1px solid #e2e8f0; }
label { font-weight: 600; }
textarea { width: 100%; box-sizing: border-box; padding: 12px; border: 1px solid #98a2b3; border-radius: 12px; font: inherit; resize: vertical; }
textarea:focus-visible, button:focus-visible { outline: 3px solid rgba(184, 134, 11, 0.45); outline-offset: 1px; }
.nr__hint { color: #5b6b7c; }
.nr__err { margin: 0; color: #b42318; font-weight: 600; }
.nr__ok { margin: 0; color: #0b5a47; font-weight: 600; }
button { min-height: 50px; padding: 0 20px; border: 0; border-radius: 12px; background: #0f2a4a; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
button:disabled { opacity: 0.5; cursor: default; }
</style>
