<script setup lang="ts">
import { ref } from 'vue';
import QIcon from '../components/QIcon.vue';
import { lang, setLang, t, tl } from '../onboarding.i18n';
import type { Lang } from '../onboarding.types';

const emit = defineEmits<{ start: []; resume: [] }>();

const ready = [
  { icon: 'id', k: 'id' },
  { icon: 'hash', k: 'ssn' },
  { icon: 'briefcase', k: 'permit' },
  { icon: 'bank', k: 'bank' },
  { icon: 'phone', k: 'phone' },
];
const pick = (l: Lang) => setLang(l);

/** Número desde el que sale todo SMS del registro (gateway TextBee). */
const SMS_NUMBER = '+18635854609';
const SMS_NUMBER_LABEL = '+1 (863) 585-4609';
const savedContact = ref(false);
const showRequired = ref(false);

const addContact = () => {
  const vcard = ['BEGIN:VCARD', 'VERSION:3.0', 'FN:QPS - Quality Property Services', 'N:;QPS;;;', 'ORG:Quality Property Services', `TEL;TYPE=CELL:${SMS_NUMBER}`, 'URL:https://www.qps1.net', 'END:VCARD'].join('\r\n');
  const url = URL.createObjectURL(new Blob([vcard], { type: 'text/vcard' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'QPS.vcf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

const start = () => {
  if (!savedContact.value) {
    showRequired.value = true;
    return;
  }
  emit('start');
};
</script>

<template>
  <div class="qj-landing">
    <section class="qj-hero">
      <p class="qj-step__eyebrow">{{ t('landing.eyebrow') }}</p>
      <h1 class="qj-hero__title" tabindex="-1">{{ t('landing.title') }}</h1>
      <p class="qj-hero__sub">{{ t('landing.subtitle') }}</p>
      <ul class="qj-pills" role="list">
        <li><QIcon name="clock" :size="15" />{{ t('landing.minutes') }}</li>
        <li><QIcon name="phone" :size="15" />{{ t('landing.mobile') }}</li>
        <li><QIcon name="lock" :size="15" />{{ t('landing.secureShort') }}</li>
      </ul>
    </section>

    <div class="qj-landing__grid">
      <section class="qj-card qj-landing__start" aria-labelledby="qj-lang-title">
        <h2 id="qj-lang-title" class="qj-section__title"><QIcon name="globe" :size="18" />{{ t('language.title') }}</h2>
        <div class="qj-choices qj-choices--2" role="radiogroup" :aria-label="t('language.title')">
          <label v-for="l in (['en', 'es'] as Lang[])" :key="l" class="qj-choice qj-langcard" :class="{ 'is-on': lang === l }">
            <input type="radio" name="qj-lang" :value="l" :checked="lang === l" @change="pick(l)" />
            <span class="mark" />
            <span>
              <span class="qj-choice__t">{{ l === 'en' ? 'English' : 'Español' }}</span>
              <span class="qj-choice__d">{{ l === 'en' ? 'United States' : 'Estados Unidos' }}</span>
            </span>
          </label>
        </div>
        <p class="qj-hint" style="margin-top: 10px">{{ t('language.subtitle') }}</p>

        <div class="qj-note qj-note--warn qj-savecontact" style="margin-top: 18px">
          <QIcon name="phone" :size="20" />
          <span>
            <strong>{{ t('saveContact.title') }}</strong>
            <a class="qj-savecontact__num" :href="`tel:${SMS_NUMBER}`">{{ SMS_NUMBER_LABEL }}</a>
            <span style="display: block; margin-top: 4px">{{ t('saveContact.body') }}</span>
            <button type="button" class="qj-btn qj-btn--gold qj-btn--block" style="margin-top: 12px" @click="addContact">
              <QIcon name="user" :size="16" />{{ t('saveContact.button') }}
            </button>
            <label class="qj-savecontact__check">
              <input v-model="savedContact" type="checkbox" @change="showRequired = false" />
              <span>{{ t('saveContact.confirm') }}</span>
            </label>
            <span v-if="showRequired && !savedContact" class="qj-savecontact__err" role="alert">{{ t('saveContact.required') }}</span>
          </span>
        </div>

        <button type="button" class="qj-btn qj-btn--primary qj-btn--block" style="margin-top: 20px" @click="start">
          {{ t('landing.start') }}<QIcon name="arrowRight" />
        </button>
        <button type="button" class="qj-btn qj-btn--text qj-btn--block" style="margin-top: 6px" @click="emit('resume')">
          {{ t('landing.resume') }}
        </button>
      </section>

      <section class="qj-card qj-landing__ready" aria-labelledby="qj-ready-title">
        <h2 id="qj-ready-title" class="qj-section__title">{{ t('landing.readyTitle') }}</h2>
        <ul class="qj-ready" role="list">
          <li v-for="r in ready" :key="r.k">
            <span class="qj-ready__ic"><QIcon :name="r.icon" :size="20" /></span>
            <span>
              <strong>{{ t(`landing.ready.${r.k}`) }}</strong>
              <span class="qj-muted qj-small" style="display: block">{{ t(`landing.ready.${r.k}Hint`) }}</span>
            </span>
          </li>
        </ul>
      </section>

      <section class="qj-card qj-landing__how" aria-labelledby="qj-how-title">
        <h2 id="qj-how-title" class="qj-section__title">{{ t('landing.howTitle') }}</h2>
        <ol class="qj-how">
          <li v-for="(s, i) in tl('landing.how')" :key="i"><span class="n">{{ i + 1 }}</span><span>{{ s }}</span></li>
        </ol>
        <div class="qj-note qj-note--secure" style="margin-top: 18px">
          <QIcon name="shield" :size="20" />
          <span><strong>{{ t('landing.privacyTitle') }}</strong>{{ t('landing.privacy') }}</span>
        </div>
      </section>
    </div>
  </div>
</template>

<style>
.qj-hero { text-align: center; padding: 18px 4px 22px; max-width: 720px; margin: 0 auto; }
.qj-hero__title { text-wrap: balance; font-family: var(--serif); font-weight: 600; font-size: clamp(30px, 8.4vw, 50px); line-height: 1.06; margin: 0 0 14px; letter-spacing: -0.025em; font-variation-settings: 'opsz' 96; }
.qj-hero__title:focus { outline: none; box-shadow: none; }
.qj-hero__sub { color: var(--muted); font-size: 16.5px; margin: 0 auto 18px; max-width: 560px; }
.qj-pills { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.qj-pills li { display: inline-flex; align-items: center; gap: 6px; background: #fff; border: 1px solid var(--line); border-radius: 99px; padding: 6px 12px; font-size: 13px; font-weight: 500; color: var(--ink-2); box-shadow: var(--shadow-1); }
.qj-pills li svg { color: var(--gold-2); }
.qj-landing__grid { display: grid; gap: 14px; }
@media (min-width: 900px) {
  .qj-landing__grid { grid-template-columns: 1.05fr 1fr; grid-template-areas: 'start ready' 'start how'; gap: 20px; align-items: start; }
  .qj-landing__start { grid-area: start; position: sticky; top: 90px; }
  .qj-landing__ready { grid-area: ready; }
  .qj-landing__how { grid-area: how; }
  .qj-hero { padding: 24px 0 36px; }
}
.qj-ready { list-style: none; padding: 0; margin: 0; display: grid; gap: 14px; }
.qj-ready li { display: flex; gap: 14px; align-items: flex-start; font-size: 15px; }
.qj-ready__ic { width: 40px; height: 40px; flex: none; border-radius: 12px; background: var(--gold-soft); color: var(--gold-2); display: grid; place-items: center; }
.qj-how { list-style: none; padding: 0; margin: 0; display: grid; gap: 12px; counter-reset: s; }
.qj-how li { display: flex; gap: 12px; align-items: flex-start; font-size: 15px; color: var(--ink-2); }
.qj-how .n { width: 26px; height: 26px; flex: none; border-radius: 50%; background: var(--navy); color: #fff; display: grid; place-items: center; font-size: 13px; font-weight: 600; }
.qj-langcard { align-items: center; }
.qj-savecontact > span { flex: 1; min-width: 0; }
.qj-savecontact__num { display: block; font-size: 20px; font-weight: 700; color: inherit; text-decoration: none; letter-spacing: 0.01em; }
.qj-savecontact__check { display: flex; gap: 10px; align-items: center; margin-top: 12px; font-weight: 600; cursor: pointer; }
.qj-savecontact__check input { width: 20px; height: 20px; flex: none; accent-color: var(--navy); }
.qj-savecontact__err { display: block; margin-top: 8px; color: #8f1c13; font-weight: 600; }
</style>
