import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

export function initScroll({ reducedMotion }) {
  if (reducedMotion) {
    return { stop() {}, start() {}, scrollTo(target) { document.querySelector(target)?.scrollIntoView(); } };
  }

  const lenis = new Lenis({ anchors: true, lerp: 0.12 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  gsap.utils.toArray('[data-speed]').forEach((el) => {
    const speed = Number(el.dataset.speed) || 0.2;
    gsap.to(el, {
      y: () => window.innerHeight * speed,
      ease: 'none',
      scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, invalidateOnRefresh: true },
    });
  });

  const reveals = gsap.utils.toArray('.reveal');
  gsap.set(reveals, { autoAlpha: 0, y: 40, scale: 0.88 });
  ScrollTrigger.batch(reveals, {
    start: 'top 90%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, {
        autoAlpha: 1,
        y: 0,
        scale: 1,
        duration: 0.7,
        stagger: 0.09,
        ease: 'back.out(2.2)',
      }),
  });

  const story = document.querySelector('.story');
  const panels = gsap.utils.toArray('.story .panel');
  if (story && panels.length === 3) {
    story.classList.add('story--pinned');
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: story,
        start: 'top top',
        end: '+=160%',
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
    });
    gsap.from(panels[0], {
      scale: 0.7,
      rotate: -10,
      autoAlpha: 0,
      duration: 0.8,
      ease: 'back.out(2)',
      scrollTrigger: { trigger: story, start: 'top 65%', once: true },
    });
    tl.from(panels[1], { y: () => window.innerHeight, rotate: 18, duration: 1, ease: 'power2.out' })
      .from(panels[2], { y: () => window.innerHeight, rotate: -16, duration: 1, ease: 'power2.out' })
      .to({}, { duration: 0.4 });
  }

  window.addEventListener('load', () => ScrollTrigger.refresh());

  return {
    stop: () => lenis.stop(),
    start: () => lenis.start(),
    scrollTo: (target) => lenis.scrollTo(target),
  };
}
