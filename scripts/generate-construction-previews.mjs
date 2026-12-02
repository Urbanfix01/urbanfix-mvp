// Generate the Dashboard turntables from UrbanFix's existing construction models.
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const mobile = path.join(root, 'apps/mobile');
const web = path.resolve(process.env.URBANFIX_WEB_ROOT || path.join(root, '../..'));
const { build } = createRequire(path.join(web, 'package.json'))('esbuild');
const fromWeb = (file) => JSON.stringify(path.join(web, 'src/lib', file));
const scenes = [
  ['hollow-wall', 'Medianera de ladrillo cerámico'],
  ['roof', 'Techo de chapa'],
  ['foundation', 'Zapata aislada'],
  ['drywall-insulated', 'Tabique acústico'],
  ['pillar', 'Pilar de luz'],
  ['tiles', 'Piso cerámico'],
  ['fence', 'Cerco de alambrado'],
  ['subfloor', 'Contrapiso de cascote'],
  ['screed', 'Carpeta cementicia'],
];
const columns = 12;
const rows = 8;
const width = 216;
const height = 162;

const bundle = await build({
  stdin: {
    resolveDir: web,
    contents: `
      import * as THREE from 'three';
      import { buildWorkScene } from ${JSON.stringify(path.join(mobile, 'embedded-design/workScenes.js'))};
      import { createConstructionMaterialScene } from ${fromWeb('pipeMaterialScene.js')};
      import { addMaterialReflections } from ${fromWeb('materialStudio.js')};
      import { disposeMaterialModel } from ${fromWeb('constructionMaterialModel.js')};

      window.renderPreviews = () => {
        const width = ${width}, height = ${height}, columns = ${columns}, rows = ${rows};
        const count = columns * rows;
        const canvas = document.createElement('canvas');
        canvas.width = width * columns;
        canvas.height = height * rows;
        const context = canvas.getContext('2d');
        const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.1;
        const scene = createConstructionMaterialScene();
        const releaseReflections = addMaterialReflections(renderer, scene, .5);
        scene.background.set('#F3ECE7');
        const pixels = new Uint8Array(width * height * 4);
        const results = [];
        try {
          for (const [id] of ${JSON.stringify(scenes)}) {
            const model = buildWorkScene(id);
            const bounds = new THREE.Box3().setFromObject(model);
            if (bounds.isEmpty()) throw new Error('Modelo vacío: ' + id);
            const pivot = new THREE.Group();
            model.position.sub(bounds.getCenter(new THREE.Vector3()));
            pivot.add(model);
            scene.add(pivot);
            const size = bounds.getSize(new THREE.Vector3());
            const distance = size.length();
            const camera = new THREE.OrthographicCamera(-width / height, width / height, 1, -1, distance / 1000, distance * 10);
            camera.position.copy(new THREE.Vector3(.65, .63, 1).normalize().multiplyScalar(distance * 2));
            camera.lookAt(0, 0, 0);
            camera.updateMatrixWorld();
            const corner = new THREE.Vector3();
            let extent = 0;
            for (let frame = 0; frame < count; frame++) {
              const angle = frame * 2 * Math.PI / count;
              for (const x of [-size.x / 2, size.x / 2]) {
                for (const y of [-size.y / 2, size.y / 2]) {
                  for (const z of [-size.z / 2, size.z / 2]) {
                    corner.set(x, y, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle).project(camera);
                    extent = Math.max(extent, Math.abs(corner.x), Math.abs(corner.y));
                  }
                }
              }
            }
            camera.zoom = .96 / extent;
            camera.updateProjectionMatrix();
            try {
              for (let frame = 0; frame < count; frame++) {
                pivot.rotation.y = frame * 2 * Math.PI / count;
                renderer.render(scene, camera);
                const gl = renderer.getContext();
                gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
                let visible = 0;
                for (let y = 0; y < height; y++) {
                  for (let x = 0; x < width; x++) {
                    const pixel = (y * width + x) * 4;
                    const difference = Math.abs(pixels[pixel] - pixels[0]) +
                      Math.abs(pixels[pixel + 1] - pixels[1]) + Math.abs(pixels[pixel + 2] - pixels[2]);
                    if (difference < 24) continue;
                    if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) throw new Error('Modelo recortado: ' + id);
                    visible++;
                  }
                }
                if (visible < 180) throw new Error('Modelo ilegible: ' + id + ', cuadro ' + frame);
                context.drawImage(renderer.domElement, frame % columns * width, Math.floor(frame / columns) * height);
              }
              results.push({ id, data: canvas.toDataURL('image/webp', .86) });
            } finally {
              scene.remove(pivot);
              disposeMaterialModel(model);
            }
          }
        } finally {
          releaseReflections();
          renderer.dispose();
          renderer.forceContextLoss();
        }
        return results;
      };
    `,
  },
  bundle: true,
  write: false,
  format: 'iife',
  plugins: [{
    name: 'urbanfix-source',
    setup(builder) {
      builder.onResolve({ filter: /^@\// }, ({ path: id }) => ({ path: path.join(web, 'src', id.slice(2)) }));
    },
  }],
});

const { PLAYWRIGHT_MODULE, PLAYWRIGHT_CHROMIUM_EXECUTABLE } = process.env;
if (!PLAYWRIGHT_MODULE || !PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
  throw new Error('Configure PLAYWRIGHT_MODULE and PLAYWRIGHT_CHROMIUM_EXECUTABLE as for generate-work-previews.mjs');
}
const { chromium } = await import(pathToFileURL(PLAYWRIGHT_MODULE));
const browser = await chromium.launch({
  executablePath: PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true, args: ['--enable-unsafe-swiftshader'],
});
let previews;
try {
  const page = await browser.newPage();
  const previewUrl = 'http://127.0.0.1:4359/construction-preview';
  await page.route('**/*', route => route.request().url() === previewUrl
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' })
    : route.abort());
  await page.goto(previewUrl);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  previews = await page.evaluate(() => window.renderPreviews());
} finally {
  await browser.close();
}

const assets = path.join(mobile, 'assets/construction-previews');
await mkdir(assets, { recursive: true });
for (const { id, data } of previews) {
  await writeFile(path.join(assets, id + '.webp'), Buffer.from(data.split(',')[1], 'base64'));
}
const imports = scenes.map(([id, name]) => `  { name: ${JSON.stringify(name)}, source: require('../../../assets/construction-previews/${id}.webp') },`);
await writeFile(path.join(mobile, 'src/screens/tabs/constructionPreviews.ts'), `// Generated by scripts/generate-construction-previews.mjs.
import type { ImageSourcePropType } from 'react-native';

export const constructionPreviewColumns = ${columns};
export const constructionPreviewRows = ${rows};
export const constructionPreviewAspectRatio = ${width} / ${height};
export const constructionPreviews: { name: string; source: ImageSourcePropType }[] = [
${imports.join('\n')}
];
`);
console.log(`Rendered ${previews.length} previews with ${columns * rows} frames each.`);
