import { createApp, nextTick } from 'vue'
import InteractionFixture from './InteractionFixture.vue'
import ComponentRegressions from './ComponentRegressions.vue'
import '../../styles.css'
import './fixture.css'

const params = new URLSearchParams(location.search)
const direction = params.get('direction') || 'ltr'
const state = params.get('state') || 'base'
document.documentElement.dir = direction

const scene = params.get('regression')
const app = scene ? createApp(ComponentRegressions, { scene, direction }) : createApp(InteractionFixture, { direction, state })
app.mount('#interaction-app')
await nextTick()
await document.fonts.ready
document.body.dataset.interactionReady = 'true'
