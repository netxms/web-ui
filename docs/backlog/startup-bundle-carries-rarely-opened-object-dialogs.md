---
worth: later
where: src/App.vue
added: 2026-12-29
---
# Startup bundle carries rarely opened object dialogs

`App.vue` imports ChangeZoneDialog and ScreenshotDialog statically, and InterfaceActionDialogs does the same with CreateInterfaceDciDialog. They bring PrimeVue Select and InputNumber into the startup download. All three are behind `v-if`, so `defineAsyncComponent` fits, as for DecommissionNodeDialog. InterfaceActionDialogs itself stays eager: it listens for the `interface:*` events.

Measured with all four dialogs lazy: startup JS about 319 -> 285 kB gzip, but the Alarms view and the Location section each load about 32 kB more. Open: whether that trade is worth it, since most sessions open such a view anyway.

Surfaced by the chunk-splitting change in `vite.config.js`.
