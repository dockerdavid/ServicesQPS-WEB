<script setup lang="ts">
import { computed, ref } from 'vue';
import QIcon from '../components/QIcon.vue';
import StepShell from '../components/StepShell.vue';
import { formatDate, formatYmd, t } from '../onboarding.i18n';
import { OnboardingServices, classifyError } from '../onboarding.services';
import { useApplicantStore } from '../onboarding.store';
import type { FileKind, StepKey } from '../onboarding.types';
import { WIZARD_STEPS } from '../onboarding.steps';
import { digits, formatUsPhone } from '../utils/validators';

/** Paso 9: resumen por tarjetas (sensibles enmascarados), editar y enviar. */
defineProps<{ eyebrow: string }>();
const emit = defineEmits<{ back: []; edit: [StepKey]; submitted: [] }>();
const store = useApplicantStore();

const certify = ref(false);
const submitting = ref(false);
const error = ref<string | null>(null);
const showErrors = ref(false);

const dr = (k: StepKey) => store.drafts[k] ?? {};
const l4 = (server?: string, local?: string) => server || (local ? digits(local).slice(-4) : '');
const masked = (v: string) => (v ? `•••• ${v}` : '—');
const fileCount = (...kinds: FileKind[]) => kinds.reduce((n, k) => n + store.filesOf(k).length, 0);

const cards = computed(() => {
  const acc = dr('account'), idn = dr('identity'), ssn = dr('ssn'), wp = dr('work_permit'), bank = dr('banking'), w9 = dr('w9');
  const addr = [idn.street, idn.apt, idn.city, [idn.state, idn.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const list: { key: StepKey; icon: string; rows: [string, string][] }[] = [
    {
      key: 'account',
      icon: 'user',
      rows: [
        [t('account.firstName'), `${acc.firstName ?? ''} ${acc.lastName ?? ''}`.trim() || '—'],
        [t('account.email'), acc.email || '—'],
        [t('account.phone'), acc.phone ? `+1 ${formatUsPhone(String(acc.phone).replace(/^\+1/, ''))}` : '—'],
      ],
    },
    {
      key: 'consent',
      icon: 'doc',
      rows: [['QPS-LEGAL-001', store.app?.consent.signed ? t('review.signedAt', { date: formatDate(store.app.consent.signedAt, true) }) : t('review.incomplete')]],
    },
    { key: 'photo', icon: 'camera', rows: [[t('photo.title'), store.fileOf('profile_photo') ? t('upload.uploaded') : '—']] },
    {
      key: 'identity',
      icon: 'id',
      rows: [
        [t('identity.docType'), idn.idType ? t(`identity.types.${idn.idType}`) : '—'],
        [t('identity.idNumber'), masked(l4(idn.idNumberLast4, idn.idNumber))],
        [t('identity.expiry'), formatYmd(idn.idExpiration) || '—'],
        [t('identity.dob'), idn.dateOfBirth ? formatYmd(idn.dateOfBirth) : idn.dateOfBirthSet ? t('review.savedPrivately') : '—'],
        [t('identity.addressTitle'), addr || '—'],
        [t('identity.photosTitle'), t('review.files', { n: fileCount('id_front', 'id_back') })],
      ],
    },
    {
      key: 'ssn',
      icon: 'hash',
      rows: [[ssn.taxIdType ? t(`ssn.types.${ssn.taxIdType}`) : t('ssn.number'), masked(l4(ssn.ssnLast4, ssn.taxId))]],
    },
    {
      key: 'work_permit',
      icon: 'briefcase',
      rows:
        wp.needsWorkPermit === false
          ? [[t('work_permit.title'), t('review.notApplicable')]]
          : [
              [t('work_permit.type'), wp.permitType ? (wp.permitType === 'other' ? wp.permitTypeOther || t('work_permit.types.other') : t(`work_permit.types.${wp.permitType}`)) : '—'],
              [t('work_permit.expiry'), formatYmd(wp.permitExpiration) || '—'],
              [t('work_permit.files'), t('review.files', { n: fileCount('work_permit') })],
            ],
    },
    {
      key: 'banking',
      icon: 'bank',
      rows: [
        [t('banking.bankName'), bank.bankName || '—'],
        [t('review.holder'), bank.accountHolderName || '—'],
        [t('banking.routing'), masked(l4(bank.routingLast4, bank.routingNumber))],
        [t('banking.account'), masked(l4(bank.accountLast4, bank.accountNumber))],
        [t('banking.accountType'), bank.accountType ? t(`banking.types.${bank.accountType}`) : '—'],
      ],
    },
    {
      key: 'w9',
      icon: 'file',
      rows: [
        [t('w9.line1'), w9.name || '—'],
        [t('w9.classTitle'), w9.taxClassification ? t(`w9.classes.${w9.taxClassification}`) : '—'],
        [t('consent.signatureTitle'), store.app?.w9.signed ? t('w9.signed') : t('review.incomplete')],
      ],
    },
  ];
  return list;
});

const missingSteps = computed(() => WIZARD_STEPS.filter((k) => k !== 'review' && !store.isComplete(k)));
const flagged = computed(() => new Map((store.app?.changeRequests ?? []).map((c) => [c.step, c.note])));

const doSubmit = async () => {
  if (submitting.value) return;
  showErrors.value = true;
  error.value = null;
  if (missingSteps.value.length) {
    error.value = t('review.missingTitle');
    return;
  }
  if (!certify.value) {
    error.value = t('review.certify');
    return;
  }
  submitting.value = true;
  try {
    await store.flushAll();
    const view = await OnboardingServices.submit();
    store.applyView(view);
    emit('submitted');
  } catch (e) {
    const info = classifyError(e);
    if (info.kind === 'validation') {
      await store.refresh();
      error.value = t('review.missingTitle');
    } else if (info.kind === 'network') error.value = t('errors.network');
    else if (info.kind === 'rate_limited') error.value = t('errors.rateLimited', { s: info.retryAfterSec ?? 60 });
    else error.value = t('errors.generic');
    store.handleBlockingError(info);
  } finally {
    submitting.value = false;
  }
};
</script>

<template>
  <StepShell
    :eyebrow="eyebrow"
    :title="t('review.title')"
    :subtitle="t('review.subtitle')"
    :busy="submitting"
    :next-label="submitting ? t('review.submitting') : t('review.submit')"
    :form-error="error"
    @back="emit('back')"
    @next="doSubmit"
  >
    <div v-if="missingSteps.length && showErrors" class="qj-note qj-note--warn" style="margin-bottom: 16px">
      <QIcon name="warn" />
      <div>
        <strong>{{ t('review.missingTitle') }}</strong>
        <ul style="margin: 4px 0 0; padding-left: 18px">
          <li v-for="k in missingSteps" :key="k"><a href="#" @click.prevent="emit('edit', k)">{{ t(`steps.${k}`) }}</a></li>
        </ul>
      </div>
    </div>

    <div class="qj-review">
      <article v-for="c in cards" :key="c.key" class="qj-rcard" :class="{ incomplete: !store.isComplete(c.key), flagged: flagged.has(c.key) }">
        <header>
          <span class="qj-rcard__ic"><QIcon :name="c.icon" :size="18" /></span>
          <div class="qj-rcard__ttl">
            <h2>{{ t(`steps.${c.key}`) }}</h2>
            <span class="qj-badge" :class="store.isComplete(c.key) ? 'ok' : 'warn'">
              <QIcon :name="store.isComplete(c.key) ? 'check' : 'alert'" :size="12" :stroke="3" />{{ store.isComplete(c.key) ? t('review.complete') : t('review.incomplete') }}
            </span>
          </div>
          <button type="button" class="qj-btn qj-btn--text qj-btn--sm qj-rcard__edit" :aria-label="`${t('common.edit')} — ${t(`steps.${c.key}`)}`" @click="emit('edit', c.key)">
            <QIcon name="edit" :size="15" />{{ t('common.edit') }}
          </button>
        </header>
        <p v-if="flagged.get(c.key)" class="qj-rcard__flag"><QIcon name="info" :size="15" />{{ flagged.get(c.key) }}</p>
        <dl>
          <div v-for="[k, v] in c.rows" :key="k">
            <dt>{{ k }}</dt>
            <dd>{{ v }}</dd>
          </div>
        </dl>
      </article>
    </div>

    <label class="qj-check" :class="{ 'is-on': certify }" style="margin-top: 22px">
      <input v-model="certify" type="checkbox" :aria-invalid="(showErrors && !certify) || undefined" />
      <span class="box"><QIcon name="check" :size="15" :stroke="3" /></span>
      <span class="txt">{{ t('review.certify') }}</span>
    </label>
    <p class="qj-lock" style="margin-top: 12px"><QIcon name="lock" :size="14" />{{ t('landing.privacy') }}</p>
  </StepShell>
</template>

<style>
.qj-review { display: grid; gap: 12px; }
.qj-rcard { border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px; background: #fff; transition: box-shadow .2s; }
.qj-rcard:hover { box-shadow: var(--shadow-1); }
.qj-rcard.incomplete { border-color: #f1d58e; background: #fffdf6; }
.qj-rcard.flagged { border-color: #e0b44a; box-shadow: 0 0 0 3px rgba(224, 180, 74, .15); }
.qj-rcard header { display: flex; align-items: center; gap: 12px; }
.qj-rcard__ttl { flex: 1; min-width: 0; display: flex; align-items: center; gap: 4px 10px; flex-wrap: wrap; }
.qj-rcard h2 { font-size: 15.5px; font-family: var(--sans); font-weight: 600; letter-spacing: 0; }
.qj-rcard__ic { width: 34px; height: 34px; border-radius: 10px; background: var(--cream); color: var(--navy); display: grid; place-items: center; flex: none; }
.qj-rcard__edit { margin-left: auto; min-height: 36px; flex: none; }
.qj-rcard__flag { display: flex; gap: 6px; font-size: 13.5px; color: var(--warn); background: var(--warn-soft); border-radius: 8px; padding: 8px 10px; margin: 10px 0 0; }
.qj-rcard dl { margin: 10px 0 0; display: grid; gap: 6px; }
.qj-rcard dl > div { display: grid; grid-template-columns: minmax(110px, 40%) 1fr; gap: 10px; font-size: 14px; }
.qj-rcard dt { color: var(--muted); }
.qj-rcard dd { margin: 0; color: var(--ink); font-weight: 500; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
.qj-badge { display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; font-weight: 600; padding: 3px 8px; border-radius: 99px; }
.qj-badge.ok { background: var(--ok-soft); color: var(--ok); }
.qj-badge.warn { background: var(--warn-soft); color: var(--warn); }
@media (max-width: 420px) { .qj-rcard dl > div { grid-template-columns: 1fr; gap: 0; } }
</style>
