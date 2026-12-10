export function scrollRecap(root: HTMLElement) {
  const viewport = root.querySelector<HTMLElement>(".recap-viewport");
  const list = viewport?.querySelector<HTMLOListElement>(".recap-list");
  if (!viewport || !list) return;

  let distance = 0;
  let animation: Animation | undefined;
  const observer = new ResizeObserver(() => {
    const overflow = Math.max(0, list.offsetHeight - viewport.clientHeight);
    if (overflow === distance) return;
    distance = overflow;
    animation?.cancel();
    if (!distance) return;

    const pause = 2200;
    const duration = 2 * pause + (distance / 36) * 1000;
    const start = "translateY(0)";
    const end = `translateY(-${distance}px)`;
    animation = list.animate(
      [
        { transform: start, offset: 0 },
        { transform: start, offset: pause / duration },
        { transform: end, offset: 1 - pause / duration },
        { transform: end, offset: 1 },
      ],
      { duration, iterations: Infinity },
    );
  });
  observer.observe(viewport);
  observer.observe(list);
  return () => {
    observer.disconnect();
    animation?.cancel();
  };
}
