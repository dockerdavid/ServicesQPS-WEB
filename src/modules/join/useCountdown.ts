import { computed, onBeforeUnmount, ref } from 'vue';

/** Cuenta regresiva en segundos (reenvío de OTP, 429). */
export const useCountdown = () => {
  const until = ref(0);
  const now = ref(Date.now());
  const timer = setInterval(() => (now.value = Date.now()), 250);
  onBeforeUnmount(() => clearInterval(timer));
  const left = computed(() => Math.max(0, Math.ceil((until.value - now.value) / 1000)));
  const start = (sec: number) => {
    until.value = Date.now() + sec * 1000;
    now.value = Date.now();
  };
  const startUntil = (ts: number) => {
    until.value = ts;
    now.value = Date.now();
  };
  return { left, start, startUntil, running: computed(() => left.value > 0) };
};
