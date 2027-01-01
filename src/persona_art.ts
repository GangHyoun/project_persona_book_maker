import './portrait_hover.css'
import type { Persona } from './engine'

export const arcanaImage = (id: string) => `${import.meta.env.BASE_URL}arcana/${id}.png`
export const personaImage = (p: Persona) => `${import.meta.env.BASE_URL}images/personas/${p.id}.webp`
export function personaPortrait(p: Persona, large=false) {
  return `<span class="portrait ${large?'large':''}">
    <img class="token" src="${arcanaImage(p.arcanaId)}" alt="" loading="lazy">
    <img class="persona-thumb" src="${personaImage(p)}" alt="" loading="lazy" decoding="async">
  </span>`
}

export function enablePortraitHover() {
  let current: HTMLElement | null = null
  function setRow(row: HTMLElement | null) {
    if (current === row) return
    current?.classList.remove('portrait-hover')
    current = row
    row?.classList.add('portrait-hover')
  }
  function update(event: PointerEvent) {
    if (event.pointerType !== 'mouse' || !(event.target instanceof Element)) {
      setRow(null)
      return
    }
    setRow(event.target.closest<HTMLElement>('button[data-detail], button[data-pick], .material-checklist label'))
  }
  document.addEventListener('pointerover', update)
  document.addEventListener('pointermove', update)
  document.addEventListener('pointerout', event => {
    if (!event.relatedTarget) setRow(null)
  })
  window.addEventListener('blur', () => setRow(null))
}
