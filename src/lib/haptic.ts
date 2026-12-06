// Android vibrates through the Vibration API. iOS has none, but toggling a native
// switch input gives a light tap on iOS 17.4 and newer.
let label: HTMLLabelElement | null = null

export function haptic(): void {
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(12)
      return
    }
    if (!label) {
      label = document.createElement('label')
      label.setAttribute('aria-hidden', 'true')
      label.style.cssText = 'position:fixed;left:0;top:0;width:44px;height:24px;opacity:0.01;pointer-events:none;z-index:-1'
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.setAttribute('switch', '')
      input.tabIndex = -1
      label.appendChild(input)
      document.body.appendChild(label)
    }
    label.click()
  } catch {
    /* no haptics available */
  }
}
