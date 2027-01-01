import images from './data/p5r/affinity-images.json'
import type { Persona } from './engine'

const icons = new Map(images.map(image => [image.id, image]))

function icon(id: string) {
  const image = icons.get(id)
  return image
    ? `<img class="${image.type}-icon" src="${import.meta.env.BASE_URL}${image.imagePath.slice(1)}" alt="${image.labelKo}" width="32" height="32">`
    : '<b aria-label="보통">—</b>'
}

export function affinityGrid(p: Persona) {
  return `<div class="affinity-grid">${Object.entries(p.affinities).map(([key,value]) => {
    const label = `${icons.get(key)?.labelKo} · ${icons.get(value)?.labelKo ?? '보통'}`
    return `<span title="${label}" role="img" aria-label="${label}">${icon(key)}${icon(value)}</span>`
  }).join('')}</div>`
}
