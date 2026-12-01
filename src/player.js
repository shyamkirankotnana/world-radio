import { countClick } from '@/api';

const STALL_MS = 12000;

export function createPlayer() {
  const audio = new Audio();
  audio.preload = 'none';
  audio.crossOrigin = null;
  const events = new EventTarget();
  let hls = null;
  let list = [];
  let index = -1;
  let loadToken = 0;
  let failStreak = 0;
  let stallTimer = null;
  let tickTimer = null;
  let clicked = false;
  let unlocked = false;

  const emit = (type, detail) => events.dispatchEvent(new CustomEvent(type, { detail }));
  const current = () => list[index] || null;

  function clearHls() {
    if (hls) {
      hls.destroy();
      hls = null;
    }
  }

  function startTicking() {
    stopTicking();
    tickTimer = setInterval(() => {
      if (!audio.paused && current()) emit('tick', current());
    }, 1000);
  }

  function stopTicking() {
    clearInterval(tickTimer);
    tickTimer = null;
  }

  function fail(token) {
    if (token !== loadToken || !current()) return;
    clearTimeout(stallTimer);
    failStreak += 1;
    const giveUp = failStreak >= Math.min(list.length, 8);
    emit('fail', { station: current(), giveUp });
    if (giveUp) {
      failStreak = 0;
      stop();
      return;
    }
    play(index + 1);
  }

  async function attach(station, token) {
    clearHls();
    const nativeHls = audio.canPlayType('application/vnd.apple.mpegurl');
    if (station.hls && !nativeHls) {
      const { default: Hls } = await import('hls.js');
      if (token !== loadToken) return;
      if (!Hls.isSupported()) throw new Error('HLS unsupported');
      hls = new Hls({ lowLatencyMode: false });
      hls.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) fail(token);
      });
      hls.loadSource(station.url);
      hls.attachMedia(audio);
    } else {
      audio.src = station.url;
    }
  }

  async function play(i) {
    if (!list.length) return;
    index = ((i % list.length) + list.length) % list.length;
    const station = current();
    const token = ++loadToken;
    clicked = false;
    clearTimeout(stallTimer);
    emit('station', { station, index });
    emit('state', 'loading');
    try {
      audio.pause();
      await attach(station, token);
      if (token !== loadToken) return;
      stallTimer = setTimeout(() => fail(token), STALL_MS);
      await audio.play();
    } catch (err) {
      if (token !== loadToken) return;
      if (err && err.name === 'NotAllowedError') {
        clearTimeout(stallTimer);
        emit('state', 'blocked');
        return;
      }
      fail(token);
    }
  }

  function stop() {
    loadToken++;
    clearTimeout(stallTimer);
    audio.pause();
    clearHls();
    audio.removeAttribute('src');
    audio.load();
    stopTicking();
    emit('state', 'stopped');
  }

  audio.addEventListener('playing', () => {
    if (!current()) return;
    clearTimeout(stallTimer);
    failStreak = 0;
    emit('state', 'playing');
    startTicking();
    const s = current();
    if (s && !clicked) {
      clicked = true;
      countClick(s.uuid);
      emit('tuned', s);
    }
  });
  audio.addEventListener('waiting', () => {
    if (current()) emit('state', 'loading');
  });
  audio.addEventListener('pause', () => {
    stopTicking();
    if (!current()) return;
    emit('state', 'paused');
  });
  audio.addEventListener('error', () => {
    if (audio.getAttribute('src') || hls) fail(loadToken);
  });

  return {
    on(type, fn) {
      events.addEventListener(type, (e) => fn(e.detail));
    },
    unlock() {
      if (unlocked || list.length) return;
      unlocked = true;
      const silent = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=';
      audio.muted = true;
      audio.src = silent;
      audio.play().catch(() => {}).finally(() => {
        if (audio.src === silent) audio.pause();
        audio.muted = false;
      });
    },
    load(stations, startIndex = 0) {
      list = stations.slice();
      failStreak = 0;
      play(startIndex);
    },
    playAt(i) {
      failStreak = 0;
      play(i);
    },
    toggle() {
      if (!current()) return;
      if (audio.paused) {
        if (!audio.getAttribute('src') && !hls) play(index);
        else audio.play().catch(() => play(index));
      } else {
        audio.pause();
      }
    },
    next() {
      failStreak = 0;
      play(index + 1);
    },
    prev() {
      failStreak = 0;
      play(index - 1);
    },
    setVolume(v) {
      audio.volume = Math.max(0, Math.min(1, v));
    },
    get volume() {
      return audio.volume;
    },
    get station() {
      return current();
    },
    get playing() {
      return !audio.paused;
    },
    get queue() {
      return list;
    },
  };
}
