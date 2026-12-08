/** Global PrimeVue pass-through options, given to `app.use(PrimeVue)`. */
export const PRIMEVUE_PT = {
  select: {
    // Select's focusable element is a span, which a <label for> cannot name, so PrimeVue names it
    // after the value it shows. FormField's label carries the id `<inputId>-label`.
    label: ({ props }) =>
      props.inputId && !props.ariaLabelledby && !props.ariaLabel
        ? { 'aria-labelledby': `${props.inputId}-label` }
        : {},
  },
}
