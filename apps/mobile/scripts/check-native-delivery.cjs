// Local verification only: never builds, uploads, sends a notification or prints a key.
const { inspectAndroidDelivery, inspectIosDelivery } = require('../config/nativeDelivery.cjs');
const variantFlag = process.argv.indexOf('--variant');
if (variantFlag >= 0) {
  const value = process.argv[variantFlag + 1];
  if (!['preview', 'production'].includes(value)) throw Error('Usá --variant preview o production.');
  process.env.APP_VARIANT = value === 'preview' ? 'preview' : 'production';
}
const platformFlag = process.argv.indexOf('--platform');
const platform = platformFlag >= 0 ? process.argv[platformFlag + 1] : process.env.EAS_BUILD_PLATFORM || 'android';
if (!['android', 'ios'].includes(platform)) throw Error('Usá --platform android o ios.');
{
  require('@expo/env').load(process.cwd(), { silent: true });
  const { exp } = require('@expo/config').getConfig(process.cwd(), { skipSDKVersionRequirement: true });
  const report = platform === 'ios' ? inspectIosDelivery(exp) : inspectAndroidDelivery(exp, process.cwd());
  console.log(JSON.stringify(report, null, 2));
  if (!(platform === 'ios' ? report.readyForIosBuild : report.readyForAndroidBuild)) process.exitCode = 1;
}
