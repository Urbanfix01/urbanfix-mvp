// Generate the offline library thumbnails from the same models as the calculators.
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const web = path.resolve(process.env.URBANFIX_WEB_ROOT || path.join(root, '../..'));
const { build } = createRequire(path.join(web, 'package.json'))('esbuild');
const lib = (name) => JSON.stringify(path.join(web, 'src/lib', name + '.js'));
const wallViewer = JSON.stringify(path.join(web, 'src/components/urbanfix/ConstructionSystemViewer3D.jsx'));
const tradesPath = path.join(root, 'apps/mobile/embedded-design/constructionLibraryTrades.mjs');
const { constructionLibraryTrades } = await import(pathToFileURL(tradesPath));
const tradeDetails = constructionLibraryTrades.flatMap((family) => family.details);
const bundle = await build({
  stdin: { resolveDir: web, contents: `
    import * as THREE from 'three';
    import { DETAIL_FAMILIES } from ${lib('constructionSystems')};
    import { buildConstructionSystemModel } from ${wallViewer};
    import { calculateDrawingElement, createDrawingElement } from ${lib('houseDrawingConstruction')};
    import { buildStructureModel } from ${lib('structureModel')};
    import { calculateFence, FENCE_DEFAULTS } from ${lib('fenceCalculator')};
    import { buildFenceModel } from ${lib('fenceModel')};
    import { calculateSubfloor } from ${lib('subfloorCalculator')};
    import { buildSubfloorModel } from ${lib('subfloorModel')};
    import { calculateTileFloor } from ${lib('tileFloorCalculator')};
    import { buildTileFloorModel } from ${lib('tileFloorModel')};
    import { calculateMetalRoof, ROOF_PROFILES } from ${lib('metalRoofCalculator')};
    import { buildMetalRoofModel } from ${lib('metalRoofModel')};
    import { getPillarReference } from ${lib('electricalPillar')};
    import { buildElectricalPillarModel } from ${lib('electricalPillarModel')};
    import { buildPipeNetwork, DEFAULT_PIPE_NETWORK } from ${lib('pipeNetwork')};
    import { buildPipeNetworkModel } from ${lib('pipeNetworkModel')};
    import { createConstructionMaterialScene } from ${lib('pipeMaterialScene')};
    import { addMaterialReflections } from ${lib('materialStudio')};
    import { disposeMaterialModel } from ${lib('constructionMaterialModel')};

    function wall(id) {
      const { root, layers, semanticLayers } = buildConstructionSystemModel(id, { length: 3, height: 2.3 });
      layers.forEach(layer => { layer.position.z = layer.userData.explodedZ; });
      semanticLayers.forEach((groups, index) => groups.forEach(group => { group.position.x += (index - 1) * .95; }));
      return root;
    }

    const builders = {
      estructuras: id => buildStructureModel(calculateDrawingElement(createDrawingElement(id)).model, { separated: true }),
      medianeras: wall,
      tabiques: wall,
      cercos: () => buildFenceModel(calculateFence({ ...FENCE_DEFAULTS, length: 5, gateWidth: 0 }), { showBase: false }),
      contrapisos: id => buildSubfloorModel(calculateSubfloor({
        mortar: id === 'contrapiso-cal' ? 'lime-cement' : 'masonry-cement',
      }), { separated: true }),
      carpetas: id => buildSubfloorModel(calculateSubfloor({ system: id }), { separated: true }),
      pisos: id => buildTileFloorModel(calculateTileFloor({ system: id.slice('piso-'.length) }), { separated: true }),
      techos: id => {
        const profile = id.slice('techo-chapa-'.length);
        return buildMetalRoofModel(calculateMetalRoof({ ...ROOF_PROFILES[profile], profile }), { showBase: false });
      },
      pilares: id => buildElectricalPillarModel(getPillarReference(id.endsWith('-tri') ? 'tri' : 'mono')),
      plomeria: () => buildPipeNetworkModel(buildPipeNetwork(DEFAULT_PIPE_NETWORK)),
    };
    const directions = {
      medianeras: [.91, .47, .84], tabiques: [.91, .47, .84], pilares: [.56, .18, 1],
      contrapisos: [.75, .62, 1], carpetas: [.76, .68, 1], plomeria: [.36, .4, 1],
    };

    function fit(camera, bounds, direction) {
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const distance = size.length();
      camera.position.set(...direction).normalize().multiplyScalar(distance * 2).add(center);
      camera.near = distance / 1000;
      camera.far = distance * 6;
      camera.zoom = 1;
      camera.lookAt(center);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const point = new THREE.Vector3();
      let extent = 0;
      for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
          for (const z of [bounds.min.z, bounds.max.z]) {
            point.set(x, y, z).project(camera);
            extent = Math.max(extent, Math.abs(point.x), Math.abs(point.y));
          }
        }
      }
      camera.zoom = .91 / extent;
      camera.updateProjectionMatrix();
    }

    window.renderLibrary = () => {
      const width = 288, height = 216;
      const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      const scene = createConstructionMaterialScene();
      const releaseReflections = addMaterialReflections(renderer, scene, .5);
      scene.background.set('#F3ECE7');
      const camera = new THREE.OrthographicCamera(-width / height, width / height, 1, -1, .01, 100);
      const pixels = new Uint8Array(width * height * 4);
      try {
        const families = [...DETAIL_FAMILIES, { id: 'plomeria', details: [{ id: 'colector-de-tanque' }] }];
        return Object.fromEntries(families.flatMap(family => family.details.map(({ id }) => {
          const model = builders[family.id](id);
          scene.add(model);
          try {
            const bounds = new THREE.Box3().setFromObject(model);
            if (bounds.isEmpty()) throw new Error('Modelo vacío: ' + id);
            const direction = id === 'contrapiso-albanileria' ? [-.75, .62, 1] : directions[family.id] || [.62, .56, 1];
            fit(camera, bounds, direction);
            renderer.render(scene, camera);
            const gl = renderer.getContext();
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
            let visible = 0;
            for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
              const p = (y * width + x) * 4;
              const difference = Math.abs(pixels[p] - pixels[0]) + Math.abs(pixels[p + 1] - pixels[1]) + Math.abs(pixels[p + 2] - pixels[2]);
              if (difference < 24) continue;
              visible++;
              if (x < 2 || y < 2 || x >= width - 2 || y >= height - 2) throw new Error('Imagen recortada: ' + id);
            }
            if (visible < 300) throw new Error('Imagen ilegible: ' + id);
            return [id, renderer.domElement.toDataURL('image/webp', .86)];
          } finally {
            scene.remove(model);
            disposeMaterialModel(model);
          }
        })));
      } finally {
        releaseReflections();
        renderer.dispose();
        renderer.forceContextLoss();
      }
    };
  ` },
  bundle: true, write: false, format: 'iife',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [{ name: 'urbanfix-library-models', setup(builder) {
    builder.onResolve({ filter: /^@\// }, ({ path: id, kind }) =>
      builder.resolve(path.join(web, 'src', id.slice(2)), { kind, resolveDir: web }));
  } }],
});

const { PLAYWRIGHT_MODULE, PLAYWRIGHT_CHROMIUM_EXECUTABLE } = process.env;
if (!PLAYWRIGHT_MODULE || !PLAYWRIGHT_CHROMIUM_EXECUTABLE) {
  throw new Error('Configure PLAYWRIGHT_MODULE and PLAYWRIGHT_CHROMIUM_EXECUTABLE as for generate-construction-previews.mjs');
}
const { chromium } = await import(pathToFileURL(PLAYWRIGHT_MODULE));
const browser = await chromium.launch({
  executablePath: PLAYWRIGHT_CHROMIUM_EXECUTABLE, headless: true, args: ['--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  const url = 'http://127.0.0.1:4359/construction-library-preview';
  await page.route('**/*', route => route.request().url() === url
    ? route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><body></body></html>' }) : route.abort());
  await page.goto(url);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const images = await page.evaluate(() => window.renderLibrary());
  for (const { id, scene } of tradeDetails) {
    if (!scene) continue;
    if (Object.hasOwn(images, id)) throw new Error(`Detalle duplicado: ${id}`);
    const image = await readFile(path.join(root, 'apps/mobile/assets/work-renders', `${scene}.webp`));
    images[id] = `data:image/webp;base64,${image.toString('base64')}`;
  }
  const missing = tradeDetails.filter(({ id }) => !images[id]);
  if (missing.length) throw new Error(`Detalles sin imagen: ${missing.map(({ id }) => id).join(', ')}`);
  await writeFile(path.join(root, 'apps/mobile/embedded-design/constructionLibraryPreviews.json'), JSON.stringify(images, null, 2) + '\n');
  console.log(`Rendered ${Object.keys(images).length} construction detail illustrations.`);
} finally {
  await browser.close();
}
