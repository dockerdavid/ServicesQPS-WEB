<script setup lang="ts">
/** Aviso grande: en Android el acceso a la app se da al correo de Google del celular. */
import QIcon from './QIcon.vue';
import { t } from '../onboarding.i18n';
</script>

<template>
  <div class="qj-androidwarn" role="alert">
    <QIcon name="phone" :size="26" />
    <div>
      <strong>{{ t('account.androidTitle') }}</strong>
      <p>{{ t('account.androidBody') }}</p>
      <p class="how">{{ t('account.androidHow') }}</p>
    </div>
  </div>
</template>

<style>
.qj-androidwarn { display: flex; gap: 12px; padding: 16px; border-radius: 12px; background: var(--err-soft); border: 2px solid #c4281b; color: #7a1710; font-size: 15px; line-height: 1.45; }
.qj-androidwarn svg { flex: none; }
.qj-androidwarn strong { display: block; font-size: 18px; line-height: 1.25; }
.qj-androidwarn p { margin: 8px 0 0; }
.qj-androidwarn .how { font-weight: 600; }
</style>
