import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

const isCompliance = !process.argv.includes('--full') && process.env.WECHAT_COMPLIANCE !== '0';
const blockedHeroIds = ['teyoupu', 'matela'];

const rootDir = resolve(process.cwd());
const templateDir = join(rootDir, 'wechat-template');
const publicAssetsDir = join(rootDir, 'public', 'assets');
const outDir = join(rootDir, 'dist', 'wechat');

const skipAssetFiles = new Set([
  join(publicAssetsDir, 'brand', 'app-icon-512.png'),
  join(publicAssetsDir, 'brand', 'favicon-64.png'),
  join(publicAssetsDir, 'brand', 'wechat-avatar-144.png'),
  ...(isCompliance
    ? blockedHeroIds.flatMap((h) => [
        join(publicAssetsDir, 'sprites', `hero-${h}.png`),
        join(publicAssetsDir, 'sprites', `hero-${h}-s2.png`),
        join(publicAssetsDir, 'sprites', `hero-${h}-s3.png`),
        join(publicAssetsDir, 'sprites', `hero-${h}-s4.png`),
      ])
    : []),
]);

function copyDir(src, dst) {
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const srcPath = join(src, entry.name);
    const dstPath = join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, dstPath);
    } else if (!skipAssetFiles.has(srcPath)) {
      copyFileSync(srcPath, dstPath);
    }
  }
}

function walkBytes(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      total += walkBytes(p);
    } else {
      total += statSync(p).size;
    }
  }
  return total;
}

if (!existsSync(join(outDir, 'game.js'))) {
  console.error('Error: dist/wechat/game.js was not generated.');
  process.exit(1);
}

copyDir(templateDir, outDir);
const outAssetsDir = join(outDir, 'assets');
rmSync(outAssetsDir, { recursive: true, force: true });
if (existsSync(publicAssetsDir)) {
  copyDir(publicAssetsDir, outAssetsDir);
}

const biomeIds = ['land', 'sea', 'crypt', 'volcano', 'heaven'];
const crossoverHeroIds = isCompliance
  ? ['kapibula', 'facai', 'manong']
  : ['teyoupu', 'matela', 'kapibula', 'facai', 'manong'];
const bossIds = ['xuanming', 'haihuang', 'zhenmu', 'rongyan', 'jielei'];
const requiredFiles = [
  'game.js',
  'game.json',
  'project.config.json',
  join('openDataContext', 'index.js'),
  join('assets', 'sprites', 'player-orb.png'),
  join('assets', 'sprites', 'player.png'),
  join('assets', 'sprites', 'player-sword.png'),
  join('assets', 'sprites', 'player-immortal.png'),
  ...crossoverHeroIds.flatMap((h) => [
    join('assets', 'sprites', `hero-${h}.png`),
    join('assets', 'sprites', `hero-${h}-s2.png`),
    join('assets', 'sprites', `hero-${h}-s3.png`),
    join('assets', 'sprites', `hero-${h}-s4.png`),
  ]),
  join('assets', 'sprites', 'world-objects.png'),
  join('assets', 'sprites', 'enemy-moth.png'),
  join('assets', 'sprites', 'enemy-feather.png'),
  join('assets', 'sprites', 'enemy-iron.png'),
  join('assets', 'sprites', 'enemy-bolt.png'),
  join('assets', 'sprites', 'enemy-wisp.png'),
  ...bossIds.map((b) => join('assets', 'sprites', `boss-${b}.png`)),
  join('assets', 'ui', 'forge-furnaces.png'),
  join('assets', 'ui', 'materials.png'),
  join('assets', 'ui', 'artifacts.png'),
  join('assets', 'ui', 'skills-meta.png'),
  join('assets', 'ui', 'variant-inlays.png'),
  join('assets', 'ui', 'forge-tools.png'),
  join('assets', 'ui', 'forge-relics.png'),
  join('assets', 'ui', 'vfx-heroes.png'),
  join('assets', 'brand', 'share-card.jpg'),
  ...biomeIds.map((b) => join('assets', 'biomes', `tile-${b}.jpg`)),
  ...biomeIds.flatMap((b) => [
    join('assets', 'biomes', `prop-${b}-a.png`),
    join('assets', 'biomes', `prop-${b}-b.png`),
  ]),
];

for (const rel of requiredFiles) {
  if (!existsSync(join(outDir, rel))) {
    console.error(`Error: Missing required WeChat package file: ${rel}`);
    process.exit(1);
  }
}

if (isCompliance) {
  const blockedAssets = blockedHeroIds.flatMap((h) => [
    join('assets', 'sprites', `hero-${h}.png`),
    join('assets', 'sprites', `hero-${h}-s2.png`),
    join('assets', 'sprites', `hero-${h}-s3.png`),
    join('assets', 'sprites', `hero-${h}-s4.png`),
  ]);
  for (const rel of blockedAssets) {
    if (existsSync(join(outDir, rel))) {
      console.error(`[build-wechat] ERROR: Blocked compliance asset leaked into package: ${rel}`);
      process.exit(1);
    }
  }

  const bundleCode = readFileSync(join(outDir, 'game.js'), 'utf-8');
  const forbiddenStrings = [
    'MAGA',
    '特有谱',
    '马特拉',
    '宇宙大统领',
    '大统领',
    '星际殖民',
    '赌城',
    '实习牛马',
    '万佛大橘仙',
    'BIG! HUGE!',
    'Y-M-C-A',
    'kill -9',
    '404 BSOD',
    'hero-teyoupu',
    'hero-matela',
    '模拟激励视频播放中',
  ];
  const leaked = forbiddenStrings.filter((token) => bundleCode.includes(token));
  if (leaked.length > 0) {
    console.error(`[build-wechat] ERROR: Forbidden compliance strings found in dist/wechat/game.js: ${leaked.join(', ')}`);
    process.exit(1);
  }
}

const totalBytes = walkBytes(outDir);
const totalKB = (totalBytes / 1024).toFixed(2);
const limitBytes = 4 * 1024 * 1024;

console.log(`[build-wechat] Mode: ${isCompliance ? 'COMPLIANCE (4 heroes)' : 'FULL (6 heroes)'}`);
console.log(`[build-wechat] Exported WeChat Mini Game to: ${outDir}`);
console.log(`[build-wechat] Total package size: ${totalKB} KB (${totalBytes} bytes / limit 4096 KB)`);

if (totalBytes > limitBytes) {
  console.error('[build-wechat] ERROR: Package exceeds WeChat 4MB main package limit!');
  process.exit(1);
}
