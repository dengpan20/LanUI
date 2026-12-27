// @vitest-environment happy-dom
import fs from 'node:fs'
import { h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import UiDatePicker from '../src/components/UiDatePicker.vue'
import UiDrawer from '../src/components/UiDrawer.vue'
import UiModal from '../src/components/UiModal.vue'
import UiPopover from '../src/components/UiPopover.vue'
import UiSelect from '../src/components/UiSelect.vue'
import UiToastHost from '../src/components/UiToastHost.vue'
import { closeOverlay, openOverlay, overlayCount } from '../src/components/overlayManager.js'

afterEach(() => {
  document.body.innerHTML = ''
  document.body.style.overflow = ''
})

function pressEscape(target = document, { consumed, ...flags } = {}) {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...flags })
  if (consumed) event.preventDefault()
  target.dispatchEvent(event)
  return event
}

describe('client overlay lifecycle', () => {
  it.each([UiDrawer, UiModal])('gives an open calendar the first Escape, even with focus elsewhere in the form', async component => {
    const wrapper = mount(component, {
      attachTo: document.body,
      props: { modelValue: true },
      slots: { default: () => [h('input', { id: 'note' }), h(UiDatePicker)] },
    })
    try {
      await nextTick()
      const note = document.querySelector('#note')
      const trigger = document.querySelector('.calendar-action')
      note.focus()
      trigger.click()
      await nextTick()
      expect(document.querySelector('.ui-calendar')).toBeTruthy()
      expect(document.activeElement).toBe(note)
      expect(overlayCount()).toBe(1)
      for (const flags of [{ isComposing: true }, { keyCode: 229 }, { consumed: true }]) {
        pressEscape(note, flags)
        await nextTick()
        expect(document.querySelector('.ui-calendar')).toBeTruthy()
        expect(wrapper.emitted('close')).toBeUndefined()
      }
      const escape = pressEscape(note)
      await nextTick()
      await nextTick()
      expect(escape.defaultPrevented).toBe(true)
      expect(wrapper.emitted('close')).toBeUndefined()
      expect(document.querySelector('.ui-calendar')).toBeNull()
      expect(document.activeElement).toBe(trigger)
      expect(document.body.style.overflow).toBe('hidden')
      pressEscape(trigger)
      expect(wrapper.emitted('close')).toHaveLength(1)
    } finally {
      wrapper.unmount()
    }
  })

  it('routes Escape to only the latest layer and releases it on disable or unmount', async () => {
    const lower = mount(UiPopover, { attachTo: document.body, props: { defaultOpen: true } })
    const modal = mount(UiModal, { attachTo: document.body, props: { modelValue: true } })
    const upper = mount(UiPopover, { attachTo: document.body, props: { modelValue: true } })
    try {
      await nextTick()
      pressEscape()
      expect(upper.emitted('close')).toHaveLength(1)
      expect(lower.emitted('close')).toBeUndefined()
      expect(modal.emitted('close')).toBeUndefined()
      // A controlled panel can decline a close request. It still owns Escape.
      await nextTick()
      pressEscape()
      expect(upper.emitted('close')).toHaveLength(2)
      expect(modal.emitted('close')).toBeUndefined()
      await upper.setProps({ disabled: true })
      pressEscape()
      expect(modal.emitted('close')).toHaveLength(1)
      expect(lower.emitted('close')).toBeUndefined()
      await upper.setProps({ disabled: false, closeOnEscape: false })
      expect(pressEscape().defaultPrevented).toBe(false)
      expect(modal.emitted('close')).toHaveLength(1)
      expect(upper.emitted('close')).toHaveLength(3) // Two escape requests and one disable.
      upper.unmount()
      await modal.setProps({ modelValue: false })
      pressEscape()
      expect(lower.emitted('close')).toHaveLength(1)
    } finally {
      upper.unmount()
      modal.unmount()
      lower.unmount()
    }
  })

  it.each([UiDrawer, UiModal])('resolves Tab at the select before it bubbles to document', async component => {
    const wrapper = mount(component, {
      attachTo: document.body,
      props: { modelValue: true },
      slots: { default: () => [
        h('input', { id: 'before' }),
        h('input', { disabled: true }),
        h(UiSelect, { options: ['A'], name: 'field', searchable: true }),
        h('button', { tabindex: -1 }),
        h('input', { id: 'after' }),
      ] },
    })
    try {
      await nextTick()
      for (const shiftKey of [false, true]) {
        document.querySelector('.ui-select-trigger').click()
        await nextTick()
        await nextTick()
        const search = document.querySelector('.ui-select-search input')
        expect(document.activeElement).toBe(search)
        search.closest('.ui-select-portal').addEventListener('keydown', event => event.stopPropagation(), { once: true })
        const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true })
        search.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement.id).toBe(shiftKey ? 'before' : 'after')
        await nextTick()
        expect(document.activeElement.id).toBe(shiftKey ? 'before' : 'after')
      }
    } finally {
      wrapper.unmount()
    }
  })

  it.each([UiDrawer,UiModal])('leaves consumed and composing Escape presses to the active control', async component => {
    const wrapper = mount(component, { attachTo:document.body, props:{ modelValue:true, title:'Form' } })
    await nextTick()
    const target = document.querySelector('[role="dialog"] button')
    for (const flags of [{ isComposing:true }, { keyCode:229 }, { consumed:true }]) {
      pressEscape(target, flags)
      expect(wrapper.emitted('close')).toBeUndefined()
    }
    pressEscape(target)
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('tracks scroll locks independently from non-modal overlay entries',()=>{
    document.body.style.overflow='auto'
    openOverlay('non-modal',380,{lockScroll:false})
    expect(document.body.style.overflow).toBe('auto')
    openOverlay('modal',400)
    expect(document.body.style.overflow).toBe('hidden')
    closeOverlay('modal')
    expect(document.body.style.overflow).toBe('auto')
    closeOverlay('non-modal')
    expect(overlayCount()).toBe(0)
  })
  it('retains the body lock until the last overlay closes', async () => {
    const modal = mount(UiModal, { attachTo:document.body, props:{ modelValue:true, title:'Modal' } })
    const drawer = mount(UiDrawer, { attachTo:document.body, props:{ modelValue:true, title:'Drawer' } })
    await nextTick(); await nextTick()
    expect(document.body.style.overflow).toBe('hidden')
    expect(overlayCount()).toBe(2)
    await drawer.setProps({ modelValue:false }); await nextTick()
    expect(document.body.style.overflow).toBe('hidden')
    expect(overlayCount()).toBe(1)
    await modal.setProps({ modelValue:false }); await nextTick()
    expect(document.body.style.overflow).toBe('')
    expect(overlayCount()).toBe(0)
    drawer.unmount(); modal.unmount()
  })

  it('returns focus to the trigger after a modal closes', async () => {
    const trigger = document.createElement('button')
    trigger.textContent = 'Open modal'
    document.body.append(trigger)
    trigger.focus()
    const modal = mount(UiModal, { attachTo:document.body, props:{ modelValue:false, title:'Review' } })
    await modal.setProps({ modelValue:true }); await nextTick(); await nextTick()
    expect(document.activeElement?.closest('.ui-modal')).toBeTruthy()
    await modal.setProps({ modelValue:false }); await nextTick()
    expect(document.activeElement).toBe(trigger)
    modal.unmount()
    expect(overlayCount()).toBe(0)
  })

  it('keeps error toasts above modal and nested overlay layers', async () => {
    const toast = mount(UiToastHost, {
      attachTo:document.body,
      props:{ items:[{ id:'save-error', type:'error', message:'Save failed', placement:'top-center' }] },
    })
    const modal = mount(UiModal, { attachTo:document.body, props:{ modelValue:true, title:'Modal' } })
    const drawer = mount(UiDrawer, { attachTo:document.body, props:{ modelValue:true, title:'Drawer' } })
    await nextTick(); await nextTick()

    const toastLayer = document.body.querySelector('.toasts-top-center')
    const modalLayer = document.body.querySelector('.ui-modal-overlay')
    const drawerLayer = document.body.querySelector('.ui-drawer-overlay')
    expect(Number(toastLayer?.style.zIndex)).toBeGreaterThan(Number(modalLayer?.style.zIndex))
    expect(Number(toastLayer?.style.zIndex)).toBeGreaterThan(Number(drawerLayer?.style.zIndex))

    drawer.unmount(); modal.unmount(); toast.unmount()
    expect(overlayCount()).toBe(0)
  })

  it('constrains centered modals to the dynamic viewport and scrolls long content internally', () => {
    const styles = fs.readFileSync('styles.css', 'utf8')
    expect(styles).toContain('.ui-modal-overlay { width:100%; height:100%; height:100dvh; min-width:0; min-height:0; grid-template-columns:minmax(0,1fr); grid-template-rows:minmax(0,1fr); overflow:hidden; }')
    expect(styles).toContain('.modal-body { min-width:0; min-height:0; padding: 20px; overflow:auto; overscroll-behavior:contain; overflow-wrap:anywhere;')
    expect(styles).toContain('.ui-modal { min-width:0; max-width:100%; max-height:100%; display:grid; grid-template-rows:auto minmax(0,1fr) auto; overflow:hidden; }')
    expect(styles).toContain('@media(max-width:600px),(max-height:600px){.ui-modal-overlay{padding-block:max(12px,env(safe-area-inset-top))')
  })
})
