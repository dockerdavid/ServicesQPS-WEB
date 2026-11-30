import { defineStore } from 'pinia';
import { OnboardingAdminServices } from '../modules/onboarding/onboarding-admin.services';

const POLL_MS = 60_000;
let timer: ReturnType<typeof setInterval> | null = null;

/** Contador de solicitudes de registro enviadas (badge "Registros" del menú). */
export const useOnboardingBadgeStore = defineStore('onboarding-badge', {
  state: () => ({ submitted: 0 }),
  actions: {
    async refresh() {
      try {
        this.submitted = await OnboardingAdminServices.countSubmitted();
      } catch {
        // API sin el módulo todavía o sin red: el badge simplemente no aparece.
      }
    },
    start() {
      if (timer) return;
      this.refresh();
      timer = setInterval(() => this.refresh(), POLL_MS);
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  },
});
