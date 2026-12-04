/** Entry point: creates the Vue application, plugs in Pinia and the router, then mounts it. */
import './assets/main.scss'
// Manrope is served by the application (no call to a font CDN): only the weights the screens use.
import '@fontsource/manrope/latin-400.css'
import '@fontsource/manrope/latin-600.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/manrope/latin-800.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
