import * as Location from 'expo-location';
import { withStartupDeadline } from '../navigation/accountBoot';
import { normalizePoint } from './projectWorkspace';

type LocationPort = Pick<typeof Location, 'hasServicesEnabledAsync' | 'getForegroundPermissionsAsync' | 'requestForegroundPermissionsAsync' | 'getCurrentPositionAsync'>;
export function manualProjectPoint(latitude: string, longitude: string) {
  const decimal = (value: string) => /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value.trim()) ? Number(value.trim().replace(',', '.')) : NaN;
  return normalizePoint({ lat: decimal(latitude), lng: decimal(longitude), source: 'manual', accuracy: null })!;
}
export async function locateProject(current: () => boolean, api: LocationPort = Location, timeout = 20000) {
  const check = () => { if (!current()) throw Object.assign(Error('La ubicación se canceló.'), { code: 'LOCATION_CANCELLED' }); };
  const run = async <T,>(operation: () => Promise<T>) => {
    check(); const result = await withStartupDeadline(operation, { timeout }); check(); return result;
  };
  try {
    if (!await run(() => api.hasServicesEnabledAsync())) throw Error('La ubicación del teléfono está apagada. Activala o cargá coordenadas manuales.');
    let permission = await run(() => api.getForegroundPermissionsAsync());
    if (permission.status !== 'granted' && permission.canAskAgain !== false) permission = await run(() => api.requestForegroundPermissionsAsync());
    if (permission.status !== 'granted') throw Error('No se habilitó la ubicación. Podés cambiar el permiso en Ajustes o cargar coordenadas manuales.');
    const position = await run(() => api.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return normalizePoint({ lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy ?? null, source: 'gps' })!;
  } catch (error) {
    if ((error as { code?: string }).code === 'STARTUP_TIMEOUT') throw Error('El GPS está tardando. Reintentá o cargá las coordenadas manualmente.');
    throw error;
  }
}
