import { readFile, writeFile, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { build, transform } from 'esbuild';
import JavaScriptObfuscator from 'javascript-obfuscator';
import { minify as minifyHTML } from 'html-minifier-terser';
import { ASSET_MANIFEST } from '../src/assets/manifest.js';
import { obfuscation, htmlMinification } from './build-config.js';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const fingerprint = data => createHash('sha256').update(data).digest('hex').slice(0, 12);
const generatedName = (name, extension, content) => `${name}.${fingerprint(content)}.${extension}`;

function replaceReference(html, original, replacement) {
  if (!html.includes(original)) throw new Error(`Missing HTML build reference: ${original}`);
  return html.replace(original, replacement);
}

async function minifyCSS(source) {
  return (await transform(source, { loader: 'css', minify: true, target: 'es2022', legalComments: 'none' })).code.trim();
}

/** Compile separately first, keeping the previous dist usable on compiler failure. */
async function buildProject({ outputDir = path.join(root, 'dist') } = {}) {
  outputDir = path.resolve(outputDir);
  if (outputDir === root || root.startsWith(outputDir + path.sep)
    || outputDir.startsWith(root + path.sep) && outputDir !== path.join(root, 'dist')) {
    throw new Error('Build output cannot overwrite project source');
  }
  await mkdir(path.dirname(outputDir), { recursive: true });
  const stage = await mkdtemp(path.join(path.dirname(outputDir), '.dist-build-'));
  const files = [];
  const assets = {};
  const cssAssets = new Map();
  const totals = { text: 0, gzip: 0, brotli: 0, images: 0 };

  async function emit(name, content, compress = false) {
    const destination = path.join(stage, name);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, content);
    files.push(name);
    if (compress) {
      const gz = gzipSync(content, { level: 9 });
      const br = brotliCompressSync(content, { params: {
        [constants.BROTLI_PARAM_QUALITY]: 11,
        [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT
      } });
      await Promise.all([writeFile(destination + '.gz', gz), writeFile(destination + '.br', br)]);
      files.push(name + '.gz', name + '.br');
      totals.text += Buffer.byteLength(content);
      totals.gzip += gz.length;
      totals.brotli += br.length;
    }
  }

  try {
    // Ship only runtime PNGs, preserving pixel data and alpha exactly.
    for (const [key, { url, ...metadata }] of Object.entries(ASSET_MANIFEST)) {
      const source = fileURLToPath(url);
      const png = await readFile(source);
      const name = `assets/${generatedName('image', 'png', png)}`;
      await emit(name, png);
      totals.images += png.length;
      assets[key] = { url: `./${name}`, ...metadata };
      cssAssets.set(source, `./${name}`);
    }

    // Bundle the npm ESM engine once; game and tools share its exported boundary.
    const vendorBuild = await build({
      absWorkingDir: root, entryPoints: ['src/engine/three.js'], bundle: true,
      write: false, outfile: 'three.js', format: 'esm', platform: 'browser',
      minify: true, target: 'es2022', legalComments: 'inline', logLevel: 'silent'
    });
    const vendor = vendorBuild.outputFiles[0].text;
    const vendorName = `vendor/${generatedName('three', 'js', vendor)}`;
    await emit(vendorName, vendor, true);
    const engineEntry = fileURLToPath(import.meta.resolve('three'));
    await emit('vendor/THREE-LICENSE.txt', await readFile(path.resolve(path.dirname(engineEntry), '../LICENSE')));

    const plugins = [{
      name: 'production-runtime',
      setup(builder) {
        builder.onResolve({ filter: /three\.js$/ }, ({ path: specifier, resolveDir }) => {
          if (path.resolve(resolveDir, specifier) === path.join(root, 'src/engine/three.js')) {
            return { path: `./${vendorName}`, external: true };
          }
        });
        builder.onLoad({ filter: /[/\\]src[/\\]assets[/\\]manifest\.js$/ }, () => ({
          contents: `const ASSET_MANIFEST = ${JSON.stringify(assets)}; for (const spec of Object.values(ASSET_MANIFEST)) spec.url = new URL(spec.url, import.meta.url).href; export { ASSET_MANIFEST };`,
          loader: 'js'
        }));
        builder.onLoad({ filter: /[/\\]src[/\\]main\.js$/ }, async ({ path: filename }) => ({
          contents: `(async () => {\n${await readFile(filename, 'utf8')}\n})();`,
          resolveDir: path.dirname(filename), loader: 'js'
        }));
      }
    }];

    async function compile(entry, name) {
      const result = await build({
        absWorkingDir: root, entryPoints: [entry], bundle: true,
        write: false, outfile: `${name}.js`, format: 'esm', platform: 'browser',
        target: 'es2022', charset: 'utf8', minify: true, treeShaking: true,
        sourcemap: false, legalComments: 'none', metafile: true, plugins, logLevel: 'silent'
      });
      const obfuscated = JavaScriptObfuscator.obfuscate(result.outputFiles[0].text, {
        ...obfuscation, identifiersPrefix: `zk_${name.replaceAll('-', '_')}_`
      }).getObfuscatedCode();
      // Self-defending is disabled so final minification can reduce helper overhead.
      const code = (await transform(obfuscated, {
        minify: true, target: 'es2022', format: 'esm', charset: 'utf8', legalComments: 'none'
      })).code;
      const filename = generatedName(name, 'js', code);
      await emit(filename, code, true);
      return { filename, bytes: Buffer.byteLength(code), sourceBytes: Object.values(result.metafile.inputs).reduce((sum, input) => sum + input.bytes, 0) };
    }

    const game = await compile('src/main.js', 'game');
    const review = await compile('tools/art-review.js', 'art-review');
    const cssResult = await build({
      absWorkingDir: root, entryPoints: ['style.css'], bundle: true, minify: true,
      write: false, outfile: 'style.css', legalComments: 'none', logLevel: 'silent',
      plugins: [{ name: 'runtime-images', setup(builder) {
        builder.onResolve({ filter: /\.png$/ }, ({ path: resource, resolveDir }) => {
          const reference = cssAssets.get(path.resolve(resolveDir, resource));
          if (!reference) throw new Error(`CSS image is missing from manifest: ${resource}`);
          return { path: reference, external: true };
        });
      } }]
    });
    const css = cssResult.outputFiles[0].text;
    const cssName = generatedName('style', 'css', css);
    await emit(cssName, css, true);

    let index = await readFile(path.join(root, 'index.html'), 'utf8');
    // The npm dependency is bundled above; development-only import maps stay out of dist.
    const importMap = /\s*<script type="importmap">[\s\S]*?<\/script>/;
    if (!importMap.test(index)) throw new Error('Missing development import map');
    index = index.replace(importMap, '');
    index = replaceReference(index, './src/main.js', `./${game.filename}`);
    index = replaceReference(index, './style.css', `./${cssName}`);
    await emit('index.html', await minifyHTML(index, { ...htmlMinification, minifyCSS }), true);
    let tool = await readFile(path.join(root, 'tools/art-review.html'), 'utf8');
    tool = replaceReference(tool, './art-review.js', `../${review.filename}`);
    await emit('tools/art-review.html', await minifyHTML(tool, { ...htmlMinification, minifyCSS }), true);

    await rm(outputDir, { recursive: true, force: true });
    await rename(stage, outputDir);
    return { outputDir, files, assets, entries: { game, review, css: cssName, vendor: vendorName }, totals };
  } catch (error) {
    await rm(stage, { recursive: true, force: true });
    throw error;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await buildProject();
  const kb = bytes => `${(bytes / 1024).toFixed(1)} KiB`;
  console.log(`Built dist/: bundled/obfuscated JS, minified HTML/CSS, ${Object.keys(result.assets).length} fingerprinted images; no source/maps.`);
  console.log(`Game JS: ${kb(result.entries.game.sourceBytes)} source → ${kb(result.entries.game.bytes)} production.`);
  console.log(`All text: ${kb(result.totals.text)} raw / ${kb(result.totals.gzip)} gzip / ${kb(result.totals.brotli)} Brotli.`);
}

export { buildProject };
