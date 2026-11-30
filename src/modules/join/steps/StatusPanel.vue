<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import QIcon from '../components/QIcon.vue';
import { formatDate, t } from '../onboarding.i18n';
import { OnboardingServices } from '../onboarding.services';
import SignedDocButton from '../components/SignedDocButton.vue';
import { useApplicantStore } from '../onboarding.store';
import { W9_CODE, type SignedDocument, type StepKey } from '../onboarding.types';

/** Estado tras enviar: línea de tiempo, notas del revisor y documentos firmados. */
const emit = defineEmits<{ fix: [StepKey]; continueDraft: [] }>();
const store = useApplicantStore();

const status = computed(() => store.app?.status ?? 'submitted');
const docs = ref<SignedDocument[]>([]);
const refreshing = ref(false);

const loadDocs = async () => {
  try {
    // Solo la copia más reciente de cada documento (el W-9 puede haberse firmado de nuevo).
    const seen = new Set<string>();
    docs.value = (await OnboardingServices.documents()).filter((d) => d.pdfUrl && !seen.has(d.code) && seen.add(d.code));
  } catch {
    docs.value = [];
  }
};
onMounted(loadDocs);

const refresh = async () => {
  refreshing.value = true;
  await store.refresh();
  await loadDocs();
  refreshing.value = false;
};

type Node = { key: string; label: string; sub?: string; state: 'done' | 'current' | 'todo' | 'bad' | 'flag' };
const timeline = computed<Node[]>(() => {
  const s = status.value;
  const submitted: Node = { key: 'submitted', label: t('status.timeline.submitted'), sub: formatDate(store.app?.submittedAt, true), state: 'done' };
  const review: Node = {
    key: 'review',
    label: t('status.timeline.review'),
    sub: t('status.reviewEta'),
    state: s === 'submitted' || s === 'in_review' ? 'current' : 'done',
  };
  let decision: Node = { key: 'decision', label: t('status.timeline.decision'), state: 'todo' };
  if (s === 'approved') decision = { key: 'decision', label: t('status.approvedLabel'), sub: formatDate(store.app?.decidedAt, true), state: 'done' };
  if (s === 'rejected') decision = { key: 'decision', label: t('status.rejectedLabel'), sub: formatDate(store.app?.decidedAt, true), state: 'bad' };
  if (s === 'needs_changes') decision = { key: 'decision', label: t('status.changesLabel'), state: 'flag' };
  return [submitted, review, decision];
});

const hero = computed(() => {
  switch (status.value) {
    case 'approved': return { icon: 'checkCircle', cls: 'ok' };
    case 'rejected': case 'withdrawn': case 'purged': return { icon: 'x', cls: 'bad' };
    case 'needs_changes': return { icon: 'edit', cls: 'flag' };
    default: return { icon: 'clock', cls: 'wait' };
  }
});
</script>

<template>
  <div class="qj-status">
    <div class="qj-status__hero">
      <div class="qj-status__icon" :class="hero.cls" aria-hidden="true"><QIcon :name="hero.icon" :size="34" /></div>
      <h1 class="qj-step__title" tabindex="-1" style="text-align: center">{{ t(`status.title.${status}`) }}</h1>
      <p class="qj-step__sub" style="text-align: center; margin-bottom: 0">{{ t(`status.body.${status}`) }}</p>
    </div>

    <ol v-if="!['withdrawn', 'purged'].includes(status)" class="qj-timeline" :aria-label="t('status.refresh')">
      <li v-for="n in timeline" :key="n.key" :class="n.state">
        <span class="dot" aria-hidden="true">
          <QIcon v-if="n.state === 'done'" name="check" :size="14" :stroke="3" />
          <QIcon v-else-if="n.state === 'bad'" name="x" :size="14" :stroke="3" />
          <QIcon v-else-if="n.state === 'flag'" name="edit" :size="13" />
          <span v-else-if="n.state === 'current'" class="pulse" />
        </span>
        <div>
          <p class="lbl">{{ n.label }}</p>
          <p v-if="n.sub" class="sub">{{ n.sub }}</p>
        </div>
      </li>
    </ol>

    <div v-if="status === 'rejected' && store.app?.rejectionReason" class="qj-note qj-note--err" style="margin-top: 18px">
      <QIcon name="info" />
      <span><strong>{{ t('status.reason') }}</strong>{{ store.app.rejectionReason }}</span>
    </div>

    <div v-if="status === 'needs_changes'" class="qj-changes">
      <article v-for="c in store.app?.changeRequests ?? []" :key="c.step" class="qj-change">
        <div>
          <p class="qj-change__step">{{ t(`steps.${c.step}`) }}</p>
          <p class="qj-change__note">“{{ c.note }}”</p>
        </div>
        <button type="button" class="qj-btn qj-btn--primary qj-btn--sm" @click="emit('fix', c.step)">
          {{ t('status.fixStep', { step: t(`steps.${c.step}`) }) }}<QIcon name="arrowRight" :size="16" />
        </button>
      </article>
    </div>

    <section class="qj-section">
      <h2 class="qj-section__title"><QIcon name="doc" :size="17" />{{ t('status.documents') }}</h2>
      <ul v-if="docs.length" class="qj-docs">
        <li v-for="doc in docs" :key="doc.id">
          <QIcon name="file" :size="20" />
          <span>
            <strong>{{ doc.code === W9_CODE ? 'IRS Form W-9' : `${doc.code} · v${doc.version}` }}</strong>
            <small v-if="doc.signedAt">{{ t('review.signedAt', { date: formatDate(doc.signedAt, true) }) }}</small>
          </span>
          <SignedDocButton :code="doc.code" small />
        </li>
      </ul>
      <p v-else class="qj-muted qj-small">{{ t('status.noDocuments') }}</p>
    </section>

    <div class="qj-status__actions">
      <button type="button" class="qj-btn qj-btn--ghost" :disabled="refreshing" @click="refresh">
        <span v-if="refreshing" class="qj-spinner" /><QIcon v-else name="refresh" />{{ t('status.refresh') }}
      </button>
      <button type="button" class="qj-btn qj-btn--text" @click="store.signOut()"><QIcon name="logOut" :size="16" />{{ t('common.signOut') }}</button>
    </div>
    <p class="qj-center qj-small qj-muted" style="margin-top: 16px">{{ t('status.contact') }} <a href="mailto:info@qps1.net">info@qps1.net</a></p>
  </div>
</template>

<style>
.qj-status__hero { display: flex; flex-direction: column; align-items: center; padding: 6px 0 10px; }
.qj-status__icon { width: 80px; height: 80px; border-radius: 50%; display: grid; place-items: center; margin-bottom: 16px; }
.qj-status__icon.wait { background: var(--gold-soft); color: var(--gold-2); box-shadow: 0 0 0 10px rgba(184, 134, 11, .07); }
.qj-status__icon.ok { background: var(--ok-soft); color: var(--ok); box-shadow: 0 0 0 10px rgba(13, 122, 95, .06); }
.qj-status__icon.bad { background: var(--err-soft); color: var(--err); }
.qj-status__icon.flag { background: var(--warn-soft); color: var(--warn); box-shadow: 0 0 0 10px rgba(224, 180, 74, .1); }
.qj-timeline { list-style: none; margin: 26px auto 0; padding: 0; max-width: 420px; }
.qj-timeline li { position: relative; display: flex; gap: 14px; padding-bottom: 22px; }
.qj-timeline li:last-child { padding-bottom: 0; }
.qj-timeline li:not(:last-child)::after { content: ''; position: absolute; left: 13px; top: 30px; bottom: 2px; width: 2px; background: var(--line); }
.qj-timeline li.done:not(:last-child)::after { background: var(--navy); }
.qj-timeline .dot { width: 28px; height: 28px; border-radius: 50%; flex: none; display: grid; place-items: center; border: 2px solid var(--line-2); background: #fff; color: #fff; }
.qj-timeline .done .dot { background: var(--navy); border-color: var(--navy); }
.qj-timeline .current .dot { border-color: var(--gold); }
.qj-timeline .bad .dot { background: var(--err); border-color: var(--err); }
.qj-timeline .flag .dot { background: #e0b44a; border-color: #e0b44a; }
.qj-timeline .pulse { width: 10px; height: 10px; border-radius: 50%; background: var(--gold); animation: qj-pulse 1.4s ease-in-out infinite; }
.qj-timeline .lbl { margin: 2px 0 0; font-weight: 600; color: var(--navy); }
.qj-timeline .todo .lbl { color: var(--faint); }
.qj-timeline .sub { margin: 0; font-size: 13.5px; color: var(--muted); }
.qj-changes { display: grid; gap: 10px; margin-top: 22px; }
.qj-change { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; justify-content: space-between; border: 1px solid #f1d58e; background: #fffdf6; border-radius: 14px; padding: 14px 16px; }
.qj-change__step { margin: 0; font-weight: 600; color: var(--navy); }
.qj-change__note { margin: 2px 0 0; color: var(--ink-2); font-size: 14.5px; }
.qj-docs { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
.qj-docs li { display: flex; align-items: center; gap: 12px; border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; color: var(--navy); }
.qj-docs li > span { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.qj-docs small { color: var(--muted); font-size: 12.5px; }
.qj-status__actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--line); }
</style>
