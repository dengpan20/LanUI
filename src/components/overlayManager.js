import { nextTick, onBeforeUnmount, onMounted, provide, readonly, ref, watch } from 'vue'
import { getDocument, isClient } from '../env.js'
import { captureFocusOrigin, focusWithRetry, registerFocusOriginTracking } from './focusUtils.js'

const stack = []
const keyLayers = []
const topOverlayZIndexState = ref(0)
let previousOverflow = ''
let scrollLocked = false

export const topOverlayZIndex = readonly(topOverlayZIndexState)

function syncScrollLock(target) {
  const shouldLock = stack.some(item => item.lockScroll)
  if (shouldLock && !scrollLocked) {
    previousOverflow = target.body.style.overflow
    scrollLocked = true
  }
  if (shouldLock) target.body.style.overflow = 'hidden'
  else if (scrollLocked) {
    target.body.style.overflow = previousOverflow
    scrollLocked = false
  }
}

export function openOverlay(id, baseZIndex = 300, options = {}) {
  const target = getDocument()
  const normalizedBase = Number.isFinite(Number(baseZIndex)) ? Number(baseZIndex) : 300
  if (!target) return normalizedBase
  const lockScroll = options.lockScroll !== false
  let entry = stack.find(item => item.id === id)
  if (!entry) {
    entry = { id, zIndex: Math.max(normalizedBase, (stack.at(-1)?.zIndex ?? normalizedBase - 20) + 20), lockScroll }
    stack.push(entry)
    topOverlayZIndexState.value = entry.zIndex
  } else entry.lockScroll = lockScroll
  syncScrollLock(target)
  return entry.zIndex
}

export function closeOverlay(id) {
  const target = getDocument()
  if (!target) return
  const index = stack.findIndex(item => item.id === id)
  if (index >= 0) stack.splice(index, 1)
  topOverlayZIndexState.value = stack.reduce((highest, item) => Math.max(highest, item.zIndex), 0)
  syncScrollLock(target)
}

export function isTopOverlay(id) {
  return stack.at(-1)?.id === id
}

export function overlayCount() {
  return stack.length
}

// Popovers participate in Escape ordering without changing dialog stacking,
// scroll locking, mask clicks or Tab containment. Listen after the focused control.
export function listenOverlayKeys(handler) {
  keyLayers.push(handler)
  function keydown(event) {
    if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
    if (event.key !== 'Escape' || keyLayers.at(-1) === handler) handler(event)
  }
  document.addEventListener('keydown', keydown)
  return () => {
    document.removeEventListener('keydown', keydown)
    keyLayers.splice(keyLayers.indexOf(handler), 1)
  }
}

function dialogTabStops(root) {
  const controls = root?.querySelectorAll('button,[href],input,select,textarea,[tabindex]') || []
  return [...controls].filter(node => node.tabIndex >= 0 && !node.matches(':disabled, input[type="hidden"]') &&
    !node.closest('[hidden], [inert]') && node.checkVisibility?.({ visibilityProperty: true }) !== false)
}

export function useDialogOverlay(id, props, emit) {
  const root = ref(null)
  const overlayZ = ref(300)
  let returnFocus = null
  let stopTracking

  function close() {
    emit('update:modelValue', false)
    emit('close')
  }

  function keydown(event, trigger) {
    if (!props.modelValue || !isTopOverlay(id)) return
    if (event.key === 'Escape' && props.closeOnEsc) {
      event.preventDefault()
      close()
      return
    }
    if (event.key !== 'Tab') return
    const items = dialogTabStops(root.value)
    if (event.shiftKey) items.reverse()
    const index = items.indexOf(trigger || document.activeElement)
    // A closing select supplies its trigger while the portal still has focus.
    // For native Tab, intervene only when focus would leave the dialog.
    if (index === items.length - 1 || (trigger && index >= 0)) {
      event.preventDefault()
      const target = items[index + 1] || items[0] || root.value
      target?.focus()
    }
  }
  provide('uiDialogTab', keydown)

  watch(() => props.modelValue, async (open, previous, onCleanup) => {
    if (!isClient) return
    if (!open) {
      if (previous) {
        await nextTick()
        if (!props.modelValue) focusWithRetry(returnFocus)
      }
      return
    }
    returnFocus = captureFocusOrigin()
    overlayZ.value = openOverlay(id)
    onCleanup(listenOverlayKeys(keydown))
    onCleanup(() => closeOverlay(id))
    await nextTick()
    if (!root.value || !props.modelValue) return
    if (isTopOverlay(id)) {
      const items = dialogTabStops(root.value)
      focusWithRetry(items.find(node => node.autofocus) || items[0] || root.value)
    }
    emit('open')
  }, { immediate: true })
  onMounted(() => { stopTracking = registerFocusOriginTracking() })
  onBeforeUnmount(() => stopTracking?.())
  return { root, overlayZ, close }
}
