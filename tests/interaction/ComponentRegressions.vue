<script setup>
import { ref } from 'vue'
import {
  UiConfigProvider, UiDatePicker, UiDrawer, UiInput, UiModal, UiPagination, UiSegmented, UiSelect,
} from '../../src/index.js'

defineProps({ scene: String, direction: String })
const open = ref(false)
const searchable = ref(false)
const allowEscape = ref(true)
const control = ref(false)
const calendarOpen = ref(false)
const note = ref('')
const lastOpen = ref(false)
const city = ref('上海')
const cities = ['上海', { label: '杭州', value: '杭州', disabled: true }, '北京', '深圳']
</script>

<template>
  <UiConfigProvider locale="zh-CN" appearance="light" :direction="direction">
    <main style="padding: 20px">
      <template v-if="scene === 'drawer' || scene === 'modal'">
        <label><input v-model="searchable" type="checkbox" id="searchable">允许搜索</label>
        <label><input v-model="allowEscape" type="checkbox" id="allow-escape">允许退出</label>
        <button id="open" @click="open = true">打开</button>
        <component :is="scene === 'drawer' ? UiDrawer : UiModal" v-model="open" title="表单" :close-on-esc="allowEscape">
          <UiInput id="previous" aria-label="上一项" />
          <UiInput disabled aria-label="禁用" />
          <UiSelect id="city" name="city" aria-label="城市" :options="cities" :searchable="searchable" />
          <UiInput disabled aria-label="禁用" />
          <UiInput id="next" aria-label="下一项" />
          <UiSelect id="last" v-model:open="lastOpen" aria-label="最后一项" :options="cities" searchable />
        </component>
      </template>
      <template v-else-if="scene === 'calendar-drawer' || scene === 'calendar-modal'">
        <label><input v-model="control" type="checkbox" id="control">日历打开时禁用父层 Esc</label>
        <label><input v-model="allowEscape" type="checkbox" id="allow-escape">允许退出</label>
        <button id="open" @click="open = true">打开</button>
        <component :is="scene === 'calendar-drawer' ? UiDrawer : UiModal" v-model="open" title="表单"
          :close-on-esc="allowEscape && !(control && calendarOpen)">
          <UiDatePicker id="date" default-value="2026-08-24" aria-label="日期" @open-change="calendarOpen = $event" />
          <UiInput id="note" v-model="note" aria-label="备注" />
        </component>
      </template>
      <div v-else-if="scene === 'width'" id="container" style="width: min(620px, 100vw - 48px)">
        <UiSelect aria-label="城市" :options="cities" />
      </div>
      <UiPagination v-else-if="scene === 'pagination' || scene === 'fixed'" :responsive="scene === 'pagination'" :total="81" :default-page="3" />
      <div v-else-if="scene === 'date'" style="display: grid; gap: 16px; width: 312px">
        <UiConfigProvider v-for="(density, index) in ['compact', 'default', 'comfortable']" :key="density" :density="density">
          <UiDatePicker default-value="2026-08-24" :size="['sm', 'md', 'lg'][index]" :aria-label="density"
            :presets="index === 1 ? [{ label: '指定日期', value: '2026-08-24' }] : []" />
        </UiConfigProvider>
        <UiDatePicker default-value="2026-08-24" readonly aria-label="只读" />
        <UiDatePicker default-value="2026-08-24" :clearable="false" aria-label="禁止清除" />
      </div>
      <template v-else-if="scene === 'segmented'">
        <UiSegmented v-model="city" :options="cities" />
        <UiInput id="next" aria-label="下一栏" />
      </template>
    </main>
  </UiConfigProvider>
</template>
