/** Runs `begin` once the opening screen has lifted, or at once when it is already gone. Returns a stop. */
export function afterBoot(begin) {
  const boot = document.getElementById('boot');
  if (!boot || boot.dataset.done) {
    begin();
    return () => {};
  }
  const watch = new MutationObserver(() => {
    if (!boot.dataset.done) return;
    watch.disconnect();
    begin();
  });
  watch.observe(boot, { attributes: true, attributeFilter: ['data-done'] });
  return () => watch.disconnect();
}
