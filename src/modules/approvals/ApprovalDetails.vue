<script setup lang="ts">
/** Qué se está aprobando: tipo de servicio, precio, unidad, fecha, cleaner, extras… */
import type { ApprovalDetail } from './approvals.services';

defineProps<{ details: ApprovalDetail[] }>();
</script>

<template>
  <dl class="detalle">
    <div v-for="d in details" :key="d.label" :class="{ principal: d.label === 'Tipo de servicio' }">
      <dt>{{ d.label }}</dt>
      <dd>
        <template v-if="d.before"><s>{{ d.before }}</s> <span aria-hidden="true">→</span> </template>{{ d.value }}
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.detalle { margin: 4px 0; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; }
.detalle > div { display: flex; justify-content: space-between; gap: 16px; padding: 9px 12px; }
.detalle > div + div { border-top: 1px solid #eef0f3; }
dt { color: #6b7280; font-size: 0.85rem; flex: none; }
dd { margin: 0; text-align: right; font-weight: 600; color: #111827; overflow-wrap: anywhere; }
dd s { font-weight: 400; color: #9ca3af; }
.principal { background: #eef3f9; }
.principal dd { font-size: 1.1rem; color: #0f2a4a; }
</style>
