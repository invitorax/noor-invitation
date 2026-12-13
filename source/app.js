(function () {
  const html = document.documentElement;
  const motion = new EventTarget();
  motion.matches = false;

  function updateMotion() {
    motion.matches = false;
    html.dataset.motion = "full";
  }
  updateMotion();
  const main = document.getElementById("ryMain");

  function startSkyBirds() {
    const sky = document.getElementById("rySky");
    const layer = document.getElementById("ryBirdLayer");
    const hero = sky.closest(".royale-hero");
    const image = hero.querySelector(".royale-hero__bg");
    const tau = Math.PI * 2;
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const angleDifference = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    let width = 0, height = 0, time = 0, previous = 0, request = 0;
    let visible = false, destination = null, pixelRatio = 1;
    const ctx = layer.getContext("2d");
    if (!ctx) return;
    const plumage = new Image();
    const whitePlumage = document.createElement("canvas");
    let birdSource = plumage;
    function buildWhitePlumage() {
      if (!plumage.naturalWidth || !plumage.naturalHeight) return;
      whitePlumage.width = plumage.naturalWidth;
      whitePlumage.height = plumage.naturalHeight;
      const wctx = whitePlumage.getContext("2d");
      if (!wctx) return;
      wctx.clearRect(0, 0, whitePlumage.width, whitePlumage.height);
      wctx.drawImage(plumage, 0, 0);
      try {
        const img = wctx.getImageData(0, 0, whitePlumage.width, whitePlumage.height);
        const d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] === 0) continue;
          const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          const shade = Math.round(234 + 21 * Math.min(1, lum * 1.45));
          d[i] = shade;
          d[i + 1] = shade;
          d[i + 2] = Math.min(255, shade + 2);
        }
        wctx.putImageData(img, 0, 0);
        birdSource = whitePlumage;
      } catch (_) {
        wctx.globalCompositeOperation = "source-in";
        wctx.fillStyle = "#ffffff";
        wctx.fillRect(0, 0, whitePlumage.width, whitePlumage.height);
        wctx.globalCompositeOperation = "source-over";
        birdSource = whitePlumage;
      }
    }
    const wingSections = [-24,116,258,432];

    // Persistent individuals keep their own depth, timing, and place in the flock.
    const flock = Array.from({ length: 9 }, (_, i) => {
      const depth = ((i * 5) % 9) / 8;
      return {index:i, depth, offset:(i-4)/4, seed:i*2.39996, delay:i*.075,
        beat:i*1.49, frequency:2.05+depth*.43, bank:0, pitch:0, yaw:0,
        size:0, x:0, y:0, vx:0, vy:0};
    });
    const paintOrder = [...flock].sort((a,b) => a.depth-b.depth);

    function route(bird, t, target) {
      const phase = .47 * t + bird.offset * .23;
      let x = .5 + .285 * Math.sin(phase) + bird.offset * .175 + .018 * Math.sin(.59*t + bird.seed);
      let y = .48 + .165 * Math.cos(phase + .2) +
        .083 * Math.sin(bird.seed) + .037 * Math.sin(.90*t + bird.seed);
      if (target) {
        // Curved passes carry the flock through the tapped patch of sky.
        // Different arrivals and turning radii keep birds moving past one another.
        const approach = clamp((t - target.start - bird.delay) / .90, 0, 1);
        const release = clamp((target.end - t) / 1.9, 0, 1);
        const blend = Math.min(approach, release);
        const weight = blend * blend * (3 - 2 * blend);
        const arc = (t - target.start) * (1.01 + .11 * bird.depth) + bird.seed * .46;
        const radius = .060 + bird.depth * .050;
        const rise = .063 + .042 * bird.depth;
        const nearX = clamp(target.x, radius, 1-radius) + radius*Math.cos(arc);
        const nearY = clamp(target.y, rise, 1-rise) + rise*Math.sin(arc);
        if (approach < 1) {
          const from = target.origins[bird.index];
          x = from.x; y = from.y;
        }
        x += (nearX - x) * weight;
        y += (nearY - y) * weight;
      }
      const inset = Math.min(bird.size * .30, width * .07);
      return {x: clamp(width*x, inset, width-inset), y: clamp(height*y, inset, height-inset)};
    }

    // Pose the three feathered sections of each wing in space on every frame.
    // Texture coordinates stay attached to the bones as the wrist and tips flex.
    function paintBird(bird, still) {
      const phase = bird.beat;
      const yaw = bird.yaw;
      const forwardX = Math.cos(yaw), forwardY = -.28 * Math.sin(yaw);
      const drive = still ? 0 : .78 + .21 * Math.sin(.85*time + bird.seed);
      const liveDepth = .94 + .08 * Math.cos(.47*time + bird.offset*.23);
      const scale = bird.size * liveDepth / 860;
      const heave = still ? 0 : .023 * bird.size * Math.sin(phase - .6);
      ctx.save();
      ctx.globalAlpha = .92 + .08*bird.depth;
      ctx.translate(bird.x, bird.y+heave);
      ctx.rotate(still ? 0 : bird.pitch);
      ctx.scale(scale,scale);

      function wing(side, far) {
        const phaseBias = side * Math.sin(.86*time+bird.seed)*.06;
        const theta = phase + phaseBias;
        const fold = still ? .13 : (1+Math.cos(theta))*.5;
        const sweep = .10 + .26*fold;
        let along = 0, across = side*14, up = 1;
        for (let j=0; j<3; j++) {
          const lo = wingSections[j], hi = wingSections[j+1];
          // The wrist reverses after the shoulder, and the primaries turn last.
          const flex = Math.sin(theta - j*.32);
          const angle = .10 - .035*j + drive*(flex>0 ? 1.14 : .88)*flex +
            side*bird.bank - .11*j*fold;
          const reach = 1 - .055*j*fold;
          const dx = -sweep*(.50 + .46*j);
          const dw = side*Math.cos(angle)*reach;
          const dh = Math.sin(angle)*reach;
          const axisX = dx*forwardX - dw*Math.sin(yaw);
          const axisY = dx*forwardY - .28*dw*forwardX - .96*dh;
          const originX = along*forwardX - across*Math.sin(yaw);
          const originY = along*forwardY - .28*across*forwardX - .96*up;
          ctx.save();
          ctx.transform(forwardX,forwardY,axisX,axisY,originX,originY);
          // The source contains a small overlap at both wing joints.
          const extra = j===2 ? 0 : .95;
          ctx.drawImage(birdSource,far ? 204 : 0,(lo+24)/2,200,(hi-lo+extra)/2,
            -208,0,400,hi-lo+extra);
          ctx.restore();
          along += dx*(hi-lo);
          across += dw*(hi-lo);
          up += dh*(hi-lo);
        }
      }
      const farSide = forwardX >= 0 ? -1 : 1;
      wing(farSide,true);
      ctx.save();
      const sideWidth = Math.sign(forwardX || 1)*Math.hypot(forwardX,.14*Math.sin(yaw));
      ctx.transform(sideWidth,forwardY,0,.96,0,0);
      ctx.drawImage(birdSource,0,232,280,96,-268,-64,560,192);
      ctx.restore();
      wing(-farSide,false);
      ctx.restore();
    }

    function draw(dt) {
      time += dt;
      if (destination && time > destination.end) destination = null;
      const still = motion.matches;
      // Calculate all steering vectors before moving any individual.
      const vectors = flock.map(bird => {
        const goal = route(bird, time, destination);
        const ahead = route(bird, time + .09, destination);
        let vx = (ahead.x - goal.x) / .09 + (goal.x - bird.x) * 2.05;
        let vy = (ahead.y - goal.y) / .09 + (goal.y - bird.y) * 2.05;
        for (const other of flock) {
          if (other === bird) continue;
          const dx = bird.x - other.x, dy = bird.y - other.y;
          const distance = Math.hypot(dx, dy);
          const room = (bird.size + other.size) * .26;
          if (distance > .01 && distance < room) {
            const force = (room - distance) * 3.2 / distance;
            vx += dx * force; vy += dy * force;
          }
        }
        const speedLimit = width * (destination ? .56 : .34);
        const scale = Math.min(1, speedLimit / Math.max(1, Math.hypot(vx,vy)));
        return {vx:vx * scale, vy:vy * scale};
      });
      flock.forEach((bird, i) => {
        if (still) {
          const cx = destination ? destination.x : .54, cy = destination ? destination.y : .53;
          bird.x = clamp(width*(cx + bird.offset*.12), bird.size*.32, width-bird.size*.32);
          bird.y = clamp(height*(cy + Math.sin(bird.seed)*.08), bird.size*.32, height-bird.size*.32);
        } else {
          const follow = 1 - Math.exp(-dt * (2.9 + bird.depth * .7));
          const {vx,vy} = vectors[i];
          bird.vx += (vx - bird.vx) * follow;
          bird.vy += (vy - bird.vy) * follow;
          bird.x += bird.vx * dt; bird.y += bird.vy * dt;
          const bearing = Math.atan2(-bird.vy * 2.35, bird.vx);
          const turn = angleDifference(bearing, bird.yaw);
          bird.yaw += clamp(turn, -2.85*dt, 2.85*dt);
          const bank = clamp(-turn*.56-.14*Math.sin(bird.yaw),-.52,.52);
          bird.bank += (bank-bird.bank)*(1-Math.exp(-dt*4));
          const inclination = clamp(bird.vy / Math.max(width*.12,Math.abs(bird.vx)), -1,1);
          bird.pitch += (.13*inclination*Math.cos(bird.yaw)-bird.pitch)*(1-Math.exp(-dt*4));
          const cadence = bird.frequency*(1+.11*Math.sin(time*1.39+bird.seed));
          bird.beat = (bird.beat+dt*cadence*tau)%tau;
        }
      });
      ctx.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      ctx.clearRect(0,0,width,height);
      if (plumage.naturalWidth) {
        for (const bird of paintOrder) paintBird(bird,still);
      }
    }
    function resize() {
      const oldWidth = width, oldHeight = height;
      width = hero.clientWidth;
      const heroHeight = hero.clientHeight;
      const drawn = Math.max(heroHeight, width*(image.naturalHeight || 1024)/(image.naturalWidth || 512));
      height = clamp(drawn * .355 - (drawn-heroHeight)/2, heroHeight*.18,heroHeight*.55);
      hero.style.setProperty("--sky-height", height + "px");
      pixelRatio = Math.min(window.devicePixelRatio || 1,2.5);
      layer.width = Math.max(1,Math.round(width*pixelRatio));
      layer.height = Math.max(1,Math.round(height*pixelRatio));
      for (const bird of flock) {
        bird.size = clamp(width*.123,38,62) * (.73 + bird.depth*.37);
        const start = route(bird, time, null);
        bird.x = oldWidth ? bird.x*width/oldWidth : start.x;
        bird.y = oldHeight ? bird.y*height/oldHeight : start.y;
      }
      draw(0);
    }
    function tick(now) {
      const dt = Math.min((now-previous)/1000,.05);
      previous = now;
      draw(dt);
      request = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(request);
      hero.classList.toggle("in-view",visible);
      previous = performance.now();
      if (visible && !document.hidden && !motion.matches) request = requestAnimationFrame(tick);
      else draw(0);
    }
    function callTo(x,y) {
      destination = {x:clamp(x,0,1), y:clamp(y,0,1), start:time, end:time+8.4,
        origins:flock.map(bird => ({x:bird.x/width, y:bird.y/height}))};
      if (motion.matches) draw(0);
    }
    sky.addEventListener("click", event => {
      const bounds = sky.getBoundingClientRect();
      if (!event.detail) { callTo(.5,.6); return; }
      callTo((event.clientX-bounds.left)/bounds.width, (event.clientY-bounds.top)/bounds.height);
    });
    sky.addEventListener("keydown", event => {
      const arrows = {ArrowLeft:[-.12,0], ArrowRight:[.12,0], ArrowUp:[0,-.12], ArrowDown:[0,.12]};
      if (!arrows[event.key]) return;
      event.preventDefault();
      const [dx,dy] = arrows[event.key];
      callTo((destination?.x ?? .5)+dx, (destination?.y ?? .6)+dy);
    });
    plumage.addEventListener("load",() => { buildWhitePlumage(); draw(0); });
    plumage.src = "./media/06-Birds/pigeon-plumage.webp";
    new ResizeObserver(resize).observe(hero);
    image.addEventListener("load",resize);
    new IntersectionObserver(([entry]) => { visible=entry.isIntersecting; sync(); }).observe(hero);
    document.addEventListener("visibilitychange",sync);
    motion.addEventListener("change",sync);
    resize();
  }

  /* =========================================================
     2. OPENING GATE (Card Up -> Doors Part -> Flaps Open)
     ========================================================= */
  const gate = document.getElementById("ryGate");
  function openInvitation() {
    if (html.classList.contains("is-open")) return;
    gate.setAttribute("aria-disabled", "true");
    gate.tabIndex = -1;
    html.classList.add("is-open");
    window.scrollTo({ top: 0, behavior: "instant" });
    startSkyBirds();
    function finishOpening() {
      gate.hidden = true;
      main.inert = false;
      html.classList.add("invitation-ready");
      updateMotion();
      document.getElementById("ryCouple").focus({ preventScroll: true });
      observeScenes();
    }
    if (motion.matches) {
      finishOpening();
    } else {
      window.setTimeout(finishOpening, 2830);
    }
  }

  if (gate) {
    gate.addEventListener("click", openInvitation);
    gate.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openInvitation();
      }
    });
  }

  /* =========================================================
     3. AMBIENT MUSIC TOGGLE (Web Audio API)
     ========================================================= */
  const musicBtn = document.getElementById("ryMusicBtn");
  let audioCtx = null;
  let musicTimer = null;
  let isPlaying = false;
  const SCALE = [261.63, 293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 523.25];
  let noteStep = 0;

  function playChimeNote() {
    if (!audioCtx || !isPlaying || document.hidden) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const pattern = [0, 2, 4, 6, 7, 4, 3, 2];
    const freq = SCALE[pattern[noteStep % pattern.length]];
    noteStep += 1;

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 2.3);
  }

  function toggleMusic() {
    isPlaying = !isPlaying;
    musicBtn.setAttribute("aria-pressed", String(isPlaying));
    musicBtn.setAttribute("aria-label", isPlaying ? "Mute music" : "Play music");

    if (isPlaying) {
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
      playChimeNote();
      musicTimer = setInterval(playChimeNote, 1300);
    } else if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  musicBtn?.addEventListener("click", toggleMusic);

  /* =========================================================
     4. SCROLL UNROLL & CEREMONY REVEAL OBSERVERS
     ========================================================= */
  function observeScenes() {
    const scenes = document.querySelectorAll(".ryc-card, .ryc-divider, .royale-date, .royale-ceremonies, .royale-outro");
    const observer = new IntersectionObserver(entries => {
      for (const {target,isIntersecting} of entries) {
        if (!isIntersecting) continue;
        target.classList.add(target.matches(".ryc-card, .ryc-divider") ? "is-visible" : "is-present");
        observer.unobserve(target);
      }
    }, {rootMargin:"0px 0px -6% 0px"});
    scenes.forEach(scene => observer.observe(scene));

    const duration = 4200;
    const cards = [...document.querySelectorAll(".royale-scroll")].map(el => ({
      el, time:0, centered:false, inView:false, started:false
    }));
    let frame = 0, previous = 0;

    function show(card, elapsed) {
      card.time = Math.min(duration,elapsed);
      const t = card.time / duration;
      // Keep the paper moving through the entire reading, with gentle starts and stops.
      const travel = t - .65*Math.sin(2*Math.PI*t)/(2*Math.PI);
      const edge = .065 + .935*travel;
      card.el.style.setProperty("--open-edge",(edge*100).toFixed(3)+"%");
      card.el.style.setProperty("--roll-thickness",(1+.24*(1-travel)).toFixed(3));
      card.el.style.setProperty("--curl-opacity",(.25+.48*(1-travel)).toFixed(3));
      card.el.classList.toggle("is-unrolled",t===1);
    }
    function playing(card) {
      return card.started && (card.inView || card.centered) && card.time<duration;
    }
    function tick(now) {
      frame = 0;
      const dt = previous ? Math.min(now-previous,100) : 0;
      previous = now;
      for (const card of cards) {
        if (playing(card)) show(card,card.time+dt);
      }
      if (cards.some(playing) && !document.hidden) frame = requestAnimationFrame(tick);
      else previous = 0;
    }
    function schedule() {
      if (!frame && !document.hidden && !motion.matches && cards.some(playing)) {
        previous = 0;
        frame = requestAnimationFrame(tick);
      }
    }
    const lookup = new Map(cards.map(card => [card.el,card]));
    const visibility = new IntersectionObserver(entries => {
      for (const {target,isIntersecting,intersectionRatio} of entries) {
        const card = lookup.get(target);
        card.inView = isIntersecting && intersectionRatio >= .42;
        if (!isIntersecting) {
          card.started = false;
          if (!motion.matches) show(card,0);
        }
      }
      schedule();
    },{root:document,threshold:[0,.42]});
    let centerObserver;
    function watchCenters() {
      centerObserver?.disconnect();
      const margin = Math.round(document.documentElement.clientHeight*.26);
      centerObserver = new IntersectionObserver(entries => {
        for (const {target,isIntersecting} of entries) {
          const card = lookup.get(target.parentElement);
          card.centered = isIntersecting;
          if (isIntersecting) card.started = true;
        }
        schedule();
      },{root:document,rootMargin:"-"+margin+"px 0px"});
      cards.forEach(card => centerObserver.observe(card.el.querySelector(".scroll-center")));
    }
    for (const card of cards) {
      card.el.classList.add("is-armed");
      show(card,motion.matches ? duration : 0);
      visibility.observe(card.el);
      const replay = card.el.querySelector(".scroll-replay");
      replay.addEventListener("click",() => {
        if (motion.matches) return;
        card.started = true;
        show(card,0);
        schedule();
      });
    }
    document.addEventListener("visibilitychange",() => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = previous = 0;
      } else schedule();
    });
    motion.addEventListener("change",() => {
      cancelAnimationFrame(frame);
      frame = previous = 0;
      for (const card of cards) {
        card.started = card.centered;
        show(card,motion.matches ? duration : 0);
      }
      schedule();
    });
    watchCenters();
    window.addEventListener("resize",watchCenters);

  }

  /* =========================================================
     5. Hanging gallery, manual swiping and automatic advance
     ========================================================= */
  const viewport = document.getElementById("ryGalleryViewport");
  const frames = Array.from(document.querySelectorAll(".gframe"));

  document.querySelectorAll(".gframe__file").forEach((input) => {
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      const slot = input.closest(".gframe__photo-slot");
      if (!slot) return;
      const reader = new FileReader();
      reader.onload = () => {
        const placeholder = slot.querySelector(".gframe__placeholder");
        if (placeholder) placeholder.style.display = "none";
        let img = slot.querySelector("img.gframe__uploaded");
        if (!img) {
          img = document.createElement("img");
          img.className = "gframe__uploaded";
          slot.prepend(img);
        }
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  });

  if (viewport && frames.length) {
    const gallery = viewport.closest(".royale-gallery");
    const play = document.getElementById("ryGalleryPlay");
    const states = frames.map(el => ({
      el: el.querySelector(".gframe__suspension"), phase: Number(el.dataset.phase), angle: 0, speed: 0, yaw: 0,
      frequency: 1.03 * Math.sqrt(120 / parseFloat(el.style.getPropertyValue("--hang")))
    }));
    let paused = motion.matches;
    let inView = false, request = 0, previous = 0;
    let lastLeft = viewport.scrollLeft, drift = 0, time = 0;
    let nextAt = 0, direction = 1, glide = null, pointer = null;
    let stops = [];

    function measureStops() {
      const limit = viewport.scrollWidth - viewport.clientWidth;
      const offsets = frames.map(frame => Math.min(limit, Math.max(0,
        frame.offsetLeft + (frame.offsetWidth - viewport.clientWidth) / 2)));
      stops = [0, ...offsets, limit].filter((value, index, all) => !index || value - all[index - 1] > 12);
      interruptGlide();
    }

    function hold(seconds = 6) {
      nextAt = performance.now() + seconds * 1000;
    }

    function interruptGlide() {
      glide = null;
      viewport.classList.remove("is-gliding");
      hold();
    }

    function nextStop(sign) {
      const here = viewport.scrollLeft;
      return sign > 0 ? stops.find(stop => stop > here + 3)
        : [...stops].reverse().find(stop => stop < here - 3);
    }

    function goTo(stop, now) {
      interruptGlide();
      if (stop === undefined) return;
      if (motion.matches || paused) {
        viewport.scrollTo({left: stop, behavior: "instant"});
        return;
      }
      viewport.classList.add("is-gliding");
      glide = { start: now, from: viewport.scrollLeft, to: stop };
    }

    function tick(now) {
      const dt = Math.min(.04, Math.max(0, (now - previous) / 1000));
      previous = now;
      time += dt;
      if (!glide && now >= nextAt && !pointer && !viewport.matches(":focus-visible") && !viewport.querySelector("input:focus")) {
        if (nextStop(direction) === undefined) direction *= -1;
        goTo(nextStop(direction), now);
      }
      if (glide) {
        const progress = Math.min(1, (now - glide.start) / 2100);
        const eased = progress * progress * progress * (10 + progress * (-15 + 6 * progress));
        viewport.scrollLeft = glide.from + (glide.to - glide.from) * eased;
        if (progress >= 1) interruptGlide();
      }
      const left = viewport.scrollLeft;
      const speed = (left - lastLeft) / Math.max(.008, dt);
      drift += (Math.max(-650, Math.min(650, speed)) - drift) * (1 - Math.exp(-dt * 9));
      lastLeft = left;
      for (const state of states) {
        const resting = 2.45 * Math.sin(time * state.frequency + state.phase);
        const goal = resting - drift * .009;
        state.speed += (goal - state.angle) * 32 * dt;
        state.speed *= Math.exp(-4.5 * dt);
        state.angle += state.speed * dt;
        state.yaw += (drift * .005 - state.yaw) * (1 - Math.exp(-4 * dt));
        state.el.style.transform = 'perspective(1000px) rotate(' + state.angle.toFixed(3) + 'deg) rotateY(' + state.yaw.toFixed(3) + 'deg)';
      }
      request = requestAnimationFrame(tick);
    }

    function sync() {
      cancelAnimationFrame(request);
      interruptGlide();
      lastLeft = viewport.scrollLeft;
      drift = 0;
      play.setAttribute("aria-label", paused ? "Play gallery motion" : "Pause gallery motion");
      play.dataset.paused = String(paused);
      if (inView && !document.hidden && !paused && !motion.matches) {
        previous = performance.now();
        hold(3.8);
        request = requestAnimationFrame(tick);
      }
    }
    play.addEventListener("click", () => { paused = !paused; sync(); });
    motion.addEventListener("change", () => {
      paused = motion.matches;
      if (motion.matches) states.forEach(state => state.el.style.removeProperty("transform"));
      sync();
    });
    new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }, { threshold: 0.12 }).observe(gallery);
    document.addEventListener("visibilitychange", sync);
    new ResizeObserver(measureStops).observe(viewport);
    document.fonts?.ready.then(measureStops);

    viewport.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      interruptGlide();
      pointer = { id: event.pointerId, x: event.clientX, left: viewport.scrollLeft,
        mouse: event.pointerType === "mouse", dragged: false };
    });
    window.addEventListener("pointermove", event => {
      if (!pointer || event.pointerId !== pointer.id || !pointer.mouse) return;
      const distance = event.clientX - pointer.x;
      if (!pointer.dragged && Math.abs(distance) < 6) return;
      if (!pointer.dragged) {
        pointer.dragged = true;
        viewport.classList.add("is-dragging");
        viewport.setPointerCapture(event.pointerId);
      }
      viewport.scrollLeft = pointer.left - distance;
    });
    let blockClickUntil = 0;
    function endPointer(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      if (pointer.dragged) blockClickUntil = performance.now() + 180;
      pointer = null;
      viewport.classList.remove("is-dragging");
      hold();
    }
    window.addEventListener("pointerup", endPointer);
    window.addEventListener("pointercancel", endPointer);
    viewport.addEventListener("lostpointercapture", endPointer);
    viewport.addEventListener("click", event => {
      if (performance.now() < blockClickUntil) { event.preventDefault(); event.stopPropagation(); }
    }, true);
    viewport.addEventListener("dragstart", event => event.preventDefault());
    viewport.addEventListener("wheel", interruptGlide, { passive: true });
    viewport.addEventListener("scroll", () => { if (!glide) hold(); }, { passive: true });
    viewport.addEventListener("focusin", interruptGlide);
    viewport.addEventListener("focusout", () => hold());
    viewport.addEventListener("keydown", event => {
      if (event.target !== viewport || !["ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      direction = event.key === "ArrowRight" ? 1 : -1;
      goTo(nextStop(direction), performance.now());
    });
    measureStops();
    sync();
  }

  /* =========================================================
     6. DATE REVEAL (1750ms / 2250ms / 2750ms + Knock + Confetti)
     ========================================================= */
  const revealBtn = document.getElementById("ryRevealBtn");
  const revealAfter = document.getElementById("ryRevealAfter");
  const confettiLayer = document.getElementById("ryConfettiLayer");
  const plaques = Array.from(document.querySelectorAll(".ry-date-plaque"));
  let dateRevealed = false;

  function burstConfetti() {
    if (!confettiLayer) return;
    const colors = ["#feb669", "#f4b6a8", "#7a2e3a", "#6b8c42", "#e85c78"];
    [14, 86].forEach((originX) => {
      for (let i = 0; i < 20; i++) {
        const piece = document.createElement("span");
        piece.className = "ry-confetti-piece";
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
        const dist = 55 + Math.random() * 110;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist + 30;

        piece.style.left = `${originX}%`;
        piece.style.top = "40%";
        piece.style.background = colors[i % colors.length];
        piece.style.borderRadius = i % 2 === 0 ? "50%" : "2px";
        piece.style.setProperty("--dx", `${dx.toFixed(1)}px`);
        piece.style.setProperty("--dy", `${dy.toFixed(1)}px`);
        piece.style.setProperty("--rot", `${Math.round(Math.random() * 360)}deg`);
        confettiLayer.appendChild(piece);
        setTimeout(() => piece.remove(), 2100);
      }
    });
  }

  revealBtn?.addEventListener("click", () => {
    if (dateRevealed) return;
    dateRevealed = true;

    const durations = motion.matches ? [0, 0, 0] : [1280, 1740, 2180];
    revealBtn.disabled = true;
    for (const [index, plaque] of plaques.entries()) {
      const strip = plaque.querySelector(".royale-date__strip");
      const count = strip.children.length;
      strip.style.setProperty("--roll-ms", durations[index] + "ms");
      strip.style.transform = "translateY(-" + ((count - 1) / count) * 100 + "%)";
      if (!motion.matches) window.setTimeout(() => plaque.classList.add("is-knock"), durations[index]);
    }
    window.setTimeout(() => {
      revealBtn.classList.add("is-hidden");
      revealAfter.classList.add("is-visible");
      revealAfter.removeAttribute("aria-hidden");
      revealAfter.setAttribute("aria-label", "Save the date, 18 December 2026");
      document.querySelector(".royale-date__plaques").setAttribute("aria-label", "Wedding date: 18 December 2026");
      if (!motion.matches) burstConfetti();
    }, durations[2]);
  });

  /* =========================================================
     7. SOCIAL ROW & MODALS (.ICS GENERATOR)
     ========================================================= */
  const modal = document.getElementById("ryModal");
  const modalTitle = document.getElementById("ryModalTitle");
  const modalBody = document.getElementById("ryModalBody");
  const modalClose = document.getElementById("ryModalClose");

  const CALENDAR_EVENTS = [
    { kicker: "WED, 16 DEC 2026", title: "Ring Ceremony", start: "20261216T190000" },
    { kicker: "THU, 17 DEC 2026 · 11 AM", title: "Mehendi", start: "20261217T110000" },
    { kicker: "THU, 17 DEC 2026 · 4 PM", title: "Haldi", start: "20261217T160000" },
    { kicker: "THU, 17 DEC 2026 · 7:30 PM", title: "Sangeet", start: "20261217T193000" },
    { kicker: "FRI, 18 DEC 2026", title: "Vivaah", start: "20261218T200000" },
    { kicker: "SAT, 19 DEC 2026", title: "Reception", start: "20261219T200000" },
  ];

  function downloadFile(content, type, filename) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = Object.assign(document.createElement("a"), { href: url, download: filename });
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function jaipurTimeToUTC(value) {
    const iso = value.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/, "$1-$2-$3T$4:$5:$6+05:30");
    return new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  }

  function downloadICS(events, filename) {
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ankita & Kaushik//Wedding//EN"];
    events.forEach((ev) => {
      lines.push(
        "BEGIN:VEVENT",
        `UID:ankita-kaushik-${ev.start}@noor-invitation`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
        `DTSTART:${jaipurTimeToUTC(ev.start)}`,
        `SUMMARY:${ev.title} — Ankita & Kaushik`,
        "LOCATION:Sharma Residence\\, Jaipur",
        "END:VEVENT"
      );
    });
    lines.push("END:VCALENDAR");

    downloadFile(lines.join("\r\n") + "\r\n", "text/calendar;charset=utf-8", filename);
  }

  let modalTrigger;
  function openModal(title, htmlContent) {
    modalTrigger = document.activeElement;
    if (!modal) return;
    modalTitle.textContent = title;
    modalBody.innerHTML = htmlContent;
    modal.hidden = false;
    main.inert = true;
    musicBtn.inert = true;
    modalClose.focus();
  }

  function closeModal() {
    if (modal) {
      modal.hidden = true;
      main.inert = false;
      musicBtn.inert = false;
      modalTrigger?.focus({ preventScroll: true });
    }
  }

  modalClose?.addEventListener("click", closeModal);
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target.hasAttribute("data-close-modal")) closeModal();
    });
    window.addEventListener("keydown", (e) => {
      if (modal.hidden) return;
      if (e.key === "Escape") closeModal();
      if (e.key === "Tab") {
        const controls = modal.querySelectorAll("a[href], button:not([disabled])");
        const first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  document.getElementById("ryIgBtn")?.addEventListener("click", () => {
    openModal(
      "Instagram",
      `
        <p class="ry-modal__text">Open Instagram to share a moment from the celebration.</p>
        <a class="ry-modal__primary" href="https://www.instagram.com/" target="_blank" rel="noopener noreferrer">Open Instagram</a>
        <button class="ry-modal__secondary" type="button" data-close-modal>Not now</button>
      `
    );
  });

  document.getElementById("ryLocBtn")?.addEventListener("click", () => {
    openModal(
      "Ceremony Locations",
      `
        <a class="ry-modal__card-row" href="https://www.google.com/maps/search/?api=1&query=Sharma%20Residence%2C%20Jaipur" target="_blank" rel="noopener noreferrer">
          <div>
            <div class="ry-modal__row-kicker">RING CEREMONY, MEHENDI, HALDI, SANGEET, VIVAAH &amp; RECEPTION</div>
            <div class="ry-modal__row-main">Sharma Residence</div>
            <div class="ry-modal__row-sub">Jaipur</div>
          </div>
          <span aria-hidden="true">↗</span>
        </a>
      `
    );
  });

  document.getElementById("ryCalBtn")?.addEventListener("click", () => {
    const rows = CALENDAR_EVENTS.map(
      (ev, idx) => `
      <button class="ry-modal__card-row" type="button" data-cal-idx="${idx}">
        <div style="text-align:left">
          <div class="ry-modal__row-kicker">${ev.kicker}</div>
          <div class="ry-modal__row-main">${ev.title}</div>
        </div>
        <span aria-hidden="true">+</span>
      </button>`
    ).join("");

    openModal(
      "Add to Calendar",
      `
        ${rows}
        <button id="ryAddAllCal" class="ry-modal__primary" type="button">Add all dates</button>
      `
    );

    modalBody.querySelectorAll("[data-cal-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ev = CALENDAR_EVENTS[Number(btn.getAttribute("data-cal-idx"))];
        if (ev) downloadICS([ev], `${ev.title.toLowerCase().replace(/\s+/g, "-")}.ics`);
      });
    });

    document.getElementById("ryAddAllCal")?.addEventListener("click", () => {
      downloadICS(CALENDAR_EVENTS, "ankita-kaushik-wedding-ceremonies.ics");
    });
  });

  /* =========================================================
     8. RSVP FORM INTERACTIONS
     ========================================================= */
  const countEl = document.getElementById("brsvpCount");
  const decBtn = document.getElementById("brsvpDec");
  const incBtn = document.getElementById("brsvpInc");
  const rsvpForm = document.getElementById("brsvpForm");
  const statusEl = document.getElementById("brsvpStatus");
  let guestCount = 1;

  function syncStepper() {
    if (!countEl || !decBtn || !incBtn) return;
    countEl.textContent = String(guestCount);
    decBtn.disabled = guestCount <= 1;
    incBtn.disabled = guestCount >= 10;
  }

  decBtn?.addEventListener("click", () => {
    if (guestCount > 1) {
      guestCount -= 1;
      syncStepper();
    }
  });

  incBtn?.addEventListener("click", () => {
    if (guestCount < 10) {
      guestCount += 1;
      syncStepper();
    }
  });
  syncStepper();

  rsvpForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = document.getElementById("brsvpName")?.value.trim();
    const phone = document.getElementById("brsvpPhone")?.value.replace(/\D/g, "");

    if (!name) {
      statusEl.textContent = "Please enter your name.";
      return;
    }
    if (!phone || phone.length < 10) {
      statusEl.textContent = "Please enter a valid 10-digit mobile number.";
      return;
    }

    const mehendi = rsvpForm.querySelector('input[name="ev_mehendi"]:checked')?.value || "No reply";
    const sangeet = rsvpForm.querySelector('input[name="ev_sangeet"]:checked')?.value || "No reply";
    const wedding = rsvpForm.querySelector('input[name="ev_wedding"]:checked')?.value || "No reply";

    const wish = document.getElementById("brsvpWish").value.trim();
    const reply = [
      "RSVP · Ankita & Kaushik", "18 December 2026", "",
      "Guest: " + name, "Contact: " + phone, "Party size: " + guestCount,
      "Mehendi: " + mehendi, "Sangeet: " + sangeet, "Wedding: " + wedding,
      "", wish
    ].join("\r\n");
    downloadFile(reply, "text/plain;charset=utf-8", "Ankita-Kaushik-RSVP.txt");
    statusEl.textContent = "Your reply is ready to share with the hosts.";
  });
})();
