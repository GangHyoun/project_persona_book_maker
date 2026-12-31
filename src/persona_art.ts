import type { Persona } from './engine'

export const arcanaImage = (id: string) => `${import.meta.env.BASE_URL}arcana/${id}.png`
export const personaImage = (p: Persona) => `${import.meta.env.BASE_URL}images/personas/${p.id}.webp`
export function personaPortrait(p: Persona, large=false) {
  return `<span class="portrait ${large?'large':''}">
    <img class="token" src="${arcanaImage(p.arcanaId)}" alt="" loading="lazy">
    <img class="persona-thumb" src="${personaImage(p)}" alt="" loading="lazy" decoding="async">
  </span>`
}
