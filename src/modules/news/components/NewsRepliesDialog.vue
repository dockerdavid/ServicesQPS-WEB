<script setup lang="ts">
/** Respuestas a una noticia: una conversación privada por persona. */
import { ref, watch } from 'vue';
import { Button, Dialog, Message, ProgressSpinner, Textarea } from 'primevue';
import { NewsServices } from '../news.services';
import type { NewsThread } from '../../../interfaces/news/news.interface';
import { getApiErrorMessage } from '../../../utils/api-error-message';

const props = defineProps<{ newsId: string | null; title?: string }>();
const emit = defineEmits<{ (e: 'close'): void }>();

const ROLES: Record<string, string> = { '1': 'Admin', '3': 'Manager', '4': 'Cleaner', '6': 'Supervisor', '7': 'QA', '8': 'Vendedor', '9': 'Admin Papel' };
const threads = ref<NewsThread[]>([]);
const drafts = ref<Record<string, string>>({});
const loading = ref(false);
const sending = ref<string | null>(null);
const error = ref('');

watch(() => props.newsId, async (id) => {
    threads.value = [];
    drafts.value = {};
    error.value = '';
    if (!id) return;
    loading.value = true;
    try {
        threads.value = await NewsServices.getReplies(id);
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudieron cargar las respuestas.');
    } finally {
        loading.value = false;
    }
}, { immediate: true });

const send = async (userId: string) => {
    const message = (drafts.value[userId] ?? '').trim();
    if (!props.newsId || !message || sending.value) return;
    sending.value = userId;
    error.value = '';
    try {
        threads.value = await NewsServices.replyToUser(props.newsId, userId, message);
        drafts.value[userId] = '';
    } catch (e) {
        error.value = getApiErrorMessage(e, 'No se pudo enviar.');
    } finally {
        sending.value = null;
    }
};
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
</script>

<template>
    <Dialog :visible="!!newsId" modal :header="title ? `Respuestas: ${title}` : 'Respuestas'" class="w-[95vw] sm:w-[40rem]" @update:visible="(v: boolean) => !v && emit('close')">
        <div v-if="loading" class="flex justify-center p-6"><ProgressSpinner style="width: 2.5rem; height: 2.5rem" /></div>
        <template v-else>
            <Message v-if="error" severity="error" class="mb-3">{{ error }}</Message>
            <p v-if="!threads.length && !error" class="text-gray-500">Todavía nadie ha respondido esta noticia.</p>
            <section v-for="t in threads" :key="t.userId" class="thread">
                <header><b>{{ t.userName }}</b> <span class="text-gray-500 text-sm">{{ ROLES[t.roleId ?? ''] ?? '' }}</span>
                    <span v-if="t.unread" class="new">{{ t.unread }} sin leer</span></header>
                <div v-for="m in t.messages" :key="m.id" class="msg" :class="{ 'msg--office': m.fromOffice }">
                    <span class="whitespace-pre-wrap break-words">{{ m.message }}</span>
                    <small>{{ m.fromOffice ? `${m.senderName || 'Oficina'} · ` : '' }}{{ when(m.createdAt) }}</small>
                </div>
                <div class="flex gap-2 items-end">
                    <Textarea v-model="drafts[t.userId]" rows="1" auto-resize maxlength="1000" class="flex-1" :placeholder="`Responder a ${t.userName}`" :aria-label="`Responder a ${t.userName}`" />
                    <Button icon="pi pi-send" aria-label="Enviar" :disabled="!(drafts[t.userId] ?? '').trim()" :loading="sending === t.userId" @click="send(t.userId)" />
                </div>
            </section>
            <p v-if="threads.length" class="text-sm text-gray-500 m-0">Le llega por SMS y notificación, con su link para seguir respondiendo.</p>
        </template>
    </Dialog>
</template>

<style scoped lang="scss">
.thread { display: flex; flex-direction: column; gap: 0.5rem; padding: 0.9rem; margin-bottom: 0.9rem; border: 1px solid #e4e7ec; border-radius: 12px; }
.new { margin-left: 0.5rem; padding: 0.1rem 0.5rem; border-radius: 999px; background: #fee4e2; color: #b42318; font-size: 0.75rem; font-weight: 600; }
.msg { align-self: flex-start; max-width: 85%; padding: 0.5rem 0.75rem; border-radius: 12px; background: #f2f4f7; }
.msg small { display: block; margin-top: 0.2rem; color: #667085; font-size: 0.72rem; }
.msg--office { align-self: flex-end; background: #dbe7f5; }
</style>
