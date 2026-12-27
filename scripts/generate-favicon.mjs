// Régénérer avec « npm run favicon » (FFmpeg requis) après remplacement du logo.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const dir = fileURLToPath(new URL('../public/', import.meta.url))
const sizes = [16, 32, 48, 64]

// Centrer le logo sans l'étirer. Prémultiplier les couleurs par l'opacité
// avant réduction évite un liseré blanc sur les onglets sombres.
const filters = [
  '[0:v]pad=max(iw\\,ih):ow:(ow-iw)/2:(oh-ih)/2:color=black@0,' +
    'format=gbrap,premultiply=inplace=1,split=' + sizes.length + sizes.map(n => `[in${n}]`).join(''),
  ...sizes.map(n => `[in${n}]scale=${n}:${n}:flags=lanczos,format=gbrap,unpremultiply=inplace=1,format=rgba[out${n}]`),
  '[out64]split[ico64][legacy]',
]

// L'ICO embarque toutes les tailles. Réutiliser le même PNG pour les anciennes
// URL SVG, car un favicon SVG ne peut pas charger une image externe.
const png = execFileSync('ffmpeg', [
  '-v', 'error', '-y', '-i', 'logo-procolis.png', '-filter_complex', filters.join(';'),
  ...sizes.flatMap(n => ['-map', n === 64 ? '[ico64]' : `[out${n}]`]),
  '-c:v', 'png', '-pred', 'mixed', 'favicon.ico',
  '-map', '[legacy]', '-c:v', 'png', '-pred', 'mixed', '-f', 'image2pipe', 'pipe:1',
], { cwd: dir })
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <image width="64" height="64" href="data:image/png;base64,${png.toString('base64')}"/>
</svg>
`
for (const file of ['favicon.svg', 'favicons.svg']) writeFileSync(`${dir}/${file}`, svg)
