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
