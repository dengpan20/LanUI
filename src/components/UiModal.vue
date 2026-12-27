<script setup>
import { useId } from 'vue'
import AppIcon from './AppIcon.vue'
import { isTopOverlay, useDialogOverlay } from './overlayManager.js'
import { useDirection, useLocale } from '../config-runtime.js'
import { useTeleportThemeScope } from '../theme-scope.js'

const {portalThemeAttrs,portalThemeStyle}=useTeleportThemeScope()
const props = defineProps({
  modelValue: Boolean,
  title: { type: String, default: '' },
  width: { type: [String, Number], default: 520 },
  closeOnMask: { type: Boolean, default: true },
  closeOnEsc: { type: Boolean, default: true },
  destroyOnClose: Boolean,
})
const emit = defineEmits(['update:modelValue','open','close'])
const uid = useId()
const titleId = `ui-modal-${uid}`
const overlayId = `modal-${uid}`
const direction = useDirection()
const { t } = useLocale()
const { root, overlayZ, close } = useDialogOverlay(overlayId, props, emit)
</script>

<template>
  <Teleport to="body">
    <Transition name="overlay-fade">
      <div v-if="modelValue || !destroyOnClose" v-show="modelValue" v-bind="portalThemeAttrs" class="overlay ui-modal-overlay" :style="[portalThemeStyle,{zIndex:overlayZ}]" @mousedown.self="closeOnMask&&isTopOverlay(overlayId)&&close()">
        <section ref="root" class="modal ui-modal" :dir="direction" role="dialog" aria-modal="true" :aria-labelledby="titleId" :style="{width:typeof width==='number'?`${width}px`:width}" tabindex="-1">
          <header class="modal-header"><slot name="header"><h3 :id="titleId">{{ title }}</h3></slot><button class="icon-btn" :aria-label="t('modal.close')" @click="close"><AppIcon name="close"/></button></header>
          <div class="modal-body"><slot/></div>
          <footer v-if="$slots.footer" class="modal-footer"><slot name="footer" :close="close"/></footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
