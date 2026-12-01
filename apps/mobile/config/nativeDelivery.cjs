const fs = require('node:fs');
const path = require('node:path');

function firebaseConfigPath(env, preview, fallback) {
  const suffix = preview ? 'PREVIEW' : 'PRODUCTION';
  return [env[`GOOGLE_SERVICES_JSON_${suffix}`], env[`GOOGLE_SERVICES_FILE_${suffix}`], env.GOOGLE_SERVICES_JSON, env.GOOGLE_SERVICES_FILE, fallback]
    .map(value => String(value || '').trim().replace(/^"|"$/g, '')).find(Boolean) || '';
}

function inspectAndroidDelivery(config, root, read = file => fs.readFileSync(file, 'utf8')) {
  const issues = [];
  const android = config.android || {};
  const apiKey = String(android.config?.googleMaps?.apiKey || '').trim();
  const maps = { configured: Boolean(apiKey) && !/example|placeholder|replace|your[_-]?key/i.test(apiKey) };
  if (!maps.configured) issues.push('Falta la clave de Maps SDK for Android para este paquete.');
  const firebase = { configured: false, packageMatches: false, projectId: null, projectNumber: null };
  if (!android.googleServicesFile) issues.push('Falta el archivo cliente google-services.json de este paquete Android.');
  else {
    try {
      const value = JSON.parse(read(path.resolve(root, android.googleServicesFile)));
      if (value.type === 'service_account' || value.private_key || value.private_key_id) {
        issues.push('Se eligió una clave privada de servidor; la app necesita el archivo cliente de Firebase.');
      } else {
        firebase.projectId = typeof value.project_info?.project_id === 'string' ? value.project_info.project_id : null;
        firebase.projectNumber = typeof value.project_info?.project_number === 'string' ? value.project_info.project_number : null;
        const client = Array.isArray(value.client) ? value.client.find(item => item.client_info?.android_client_info?.package_name === android.package) : null;
        firebase.packageMatches = Boolean(client);
        firebase.configured = Boolean(client?.client_info?.mobilesdk_app_id && firebase.projectId && firebase.projectNumber);
        if (config.extra?.firebaseProjectId && firebase.projectId !== config.extra.firebaseProjectId) {
          firebase.configured = false;
          issues.push('El archivo Firebase corresponde a otro proyecto.');
        }
        if (!firebase.packageMatches) issues.push('El archivo Firebase pertenece a otro paquete Android.');
        else if (!firebase.configured) issues.push('El archivo cliente Firebase está incompleto.');
      }
    } catch { issues.push('No se pudo leer el archivo cliente Firebase; verificá la ruta privada y su formato JSON.'); }
  }
  return { package: android.package || null, maps, firebase, readyForAndroidBuild: issues.length === 0, issues,
    externalChecks: ['Credencial FCM V1 del mismo proyecto en Expo.', 'Restricciones Maps del paquete y SHA-1 de la firma instalada.', 'Registro de teléfonos y envío del servidor.', 'Recepción y apertura de avisos en el teléfono.'] };
}
function inspectIosDelivery(config) {
  const issues = [];
  const bundleIdentifier = config.ios?.bundleIdentifier || '';
  const projectId = config.extra?.eas?.projectId || '';
  const plugin = (config.plugins || []).find(item => (Array.isArray(item) ? item[0] : item) === 'expo-notifications');
  if (!/^(?:[a-zA-Z][a-zA-Z0-9_-]*\.)+[a-zA-Z][a-zA-Z0-9_-]*$/.test(bundleIdentifier)) issues.push('Falta el identificador de la app de iPhone.');
  if (projectId !== '834bb60b-4d87-4372-9495-7d3b48b30b4b') issues.push('El proyecto de avisos no corresponde a UrbanFix.');
  if (!plugin) issues.push('Falta la configuración nativa de notificaciones de iPhone.');
  if (Array.isArray(plugin) && plugin[1]?.enableBackgroundRemoteNotifications) issues.push('Esta entrega usa avisos visibles, no ejecución silenciosa en segundo plano.');
  return { bundleIdentifier: bundleIdentifier || null, projectIdentified: Boolean(projectId), notificationsPlugin: Boolean(plugin),
    readyForIosBuild: issues.length === 0, issues,
    externalChecks: ['Credencial APNs asociada al mismo bundle en Expo.', 'Firma y perfil de distribución vigentes al compilar.', 'Registro y recepción en iPhone físico.'] };
}
module.exports = { firebaseConfigPath, inspectAndroidDelivery, inspectIosDelivery };
