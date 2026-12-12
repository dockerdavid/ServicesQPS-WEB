import type { NavigationGuardNext, RouteLocationNormalized } from 'vue-router';
import { useAuthStore } from '../store/auth.store';
import { useUserStore } from '../store/user.store';
import { homeRouteFor, resolveRoleRoutes } from './role-routes';


const authGuard = (
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  next: NavigationGuardNext
): void => {
  const authStore = useAuthStore();
  const userStore = useUserStore();
  const isAuthenticated = authStore.token;

  // Enlace de aprobación del SMS: público, con o sin sesión y para cualquier rol.
  if (to.path.startsWith('/approve/')) {
    next();
    return;
  }

  // Auto-registro público de cleaners: sin sesión y para cualquiera.
  if (to.path === '/join' || to.path.startsWith('/join/')) {
    next();
    return;
  }

  // Link personal del SMS para leer y responder una noticia.
  if (to.path.startsWith('/n/')) {
    next();
    return;
  }

  const publicPaths = ['/auth', '/support'];

  if (!isAuthenticated) {
    if (!publicPaths.includes(to.path)) {
      next('/auth');
    } else {
      next();
    }
    return;
  }

  const roleName = userStore?.userData?.role?.name;
  const roleId = userStore?.userData?.roleId;
  if (!roleName && !roleId) {
    next();
    return;
  }

  // Rol que la web no conoce: la API sigue validando permisos, asi que es
  // mejor dejarlo pasar que encerrarlo en notFound.
  const allowedRoutes = resolveRoleRoutes(roleName, roleId);
  if (allowedRoutes.length === 0) {
    next();
    return;
  }

  if (to.name !== 'notFound' && allowedRoutes.includes(to.name as string)) {
    next();
    return;
  }

  /**
   * Ruta sin permiso o inexistente: antes caia en la pantalla 404, que en el
   * celular es un callejon sin salida (le paso al Cheo al tocar un servicio en
   * el calendario). Ahora vuelve a la primera pantalla de su rol, que siempre
   * esta permitida, asi que no puede formar un bucle.
   */
  const home = homeRouteFor(roleName, roleId);
  if (home && home !== to.name) {
    next({ name: home, replace: true });
    return;
  }

  next();
};

export default authGuard;
