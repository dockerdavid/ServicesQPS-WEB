/** Celular desde el que navega; null si es un computador. */
export const detectDevice = (ua: string = navigator.userAgent): 'ios' | 'android' | null =>
  /android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) ? 'ios' : null;
