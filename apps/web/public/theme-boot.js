// Applies the saved theme before the first paint, so signed-in pages never flash light.
// Same rules as src/lib/theme.ts. A separate file because the CSP refuses inline scripts.
(function () {
  var signedInPage = /^\/(teacher|student|admin|profile|notifications|contacts)(\/|$)/
  if (!signedInPage.test(window.location.pathname)) return
  var saved = null
  try {
    saved = window.localStorage.getItem('evalune.theme')
  } catch (error) {
    // Storage blocked: follow the device.
  }
  var dark = saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  if (dark) document.documentElement.classList.add('dark')
})()
